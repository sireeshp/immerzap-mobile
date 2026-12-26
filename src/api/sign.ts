/**
 * The API's client gate: every call says which app it is from (`X-App-Key`), when (`X-App-Ts`) and, where the app can keep a secret,
 * proves it with an HMAC-SHA256 signature (`X-App-Sig`) over the method, path, query and body. A website cannot keep a secret, so it sends the key only.
 * With no key configured (the default) nothing is added. The key id and secret come from the build's environment (APP_KEY_ID, APP_KEY_SECRET), never from the code.
 */
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;
const KEY = extra.appKeyId;
// Never used on the web: a browser can read anything it is given.
const SECRET = Platform.OS === 'web' ? undefined : extra.appKeySecret;

const utf8 = (s: string) => new TextEncoder().encode(s);
const hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b as ArrayBuffer), x => x.toString(16).padStart(2, '0')).join('');
const sha256 = (b: Uint8Array) => Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, b as unknown as BufferSource);

/** HMAC-SHA256 (RFC 2104) from plain SHA-256 digests, as the platform offers no HMAC. */
export async function hmacHex(secret: string, message: string): Promise<string> {
  let key = utf8(secret);
  if (key.length > 64) key = new Uint8Array(await sha256(key));
  const pad = (byte: number) => { const p = new Uint8Array(64).fill(byte); key.forEach((k, i) => { p[i] = k ^ byte; }); return p; };
  const inner = new Uint8Array(await sha256(concat(pad(0x36), utf8(message))));
  return hex(await sha256(concat(pad(0x5c), inner)));
}
const concat = (a: Uint8Array, b: Uint8Array) => { const out = new Uint8Array(a.length + b.length); out.set(a); out.set(b, a.length); return out; };

/** Python's `urlencode` rules: letters, digits and `_.-~` stay; a space is `+`; the rest is %XX. */
const quote = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`).replace(/%20/g, '+');
const unquote = (s: string) => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; } };

/** The query pairs sorted by name then value and encoded again, so both sides sign the same text. */
export function canonicalQuery(query: string): string {
  return query.split('&').filter(Boolean)
    .map(p => { const i = p.indexOf('='); return (i < 0 ? [unquote(p), ''] : [unquote(p.slice(0, i)), unquote(p.slice(i + 1))]) as [string, string]; })
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))
    .map(([k, v]) => `${quote(k)}=${quote(v)}`).join('&');
}

/** The headers for one call, signed afresh (a repeated signature is refused). `body` is exactly the text that is sent. */
export async function gateHeaders(method: string, url: string, body?: string, now = Date.now()): Promise<Record<string, string>> {
  if (!KEY) return {};
  const ts = String(Math.floor(now / 1000));
  const headers: Record<string, string> = { 'X-App-Key': KEY, 'X-App-Ts': ts };
  if (!SECRET) return headers;
  const u = new URL(url);
  let path = u.pathname;
  try { path = decodeURIComponent(path); } catch { /* sign it as it is */ }
  const digest = hex(await sha256(utf8(body ?? '')));
  const message = `${ts}\n${method.toUpperCase()}\n${path}\n${canonicalQuery(u.search.replace(/^\?/, ''))}\n${digest}`;
  headers['X-App-Sig'] = await hmacHex(SECRET, message);
  return headers;
}
