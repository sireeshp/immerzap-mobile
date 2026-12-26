/** Every API call goes through here: client headers, sign-in and errors. */
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { endLocalSession, getSession, hydrateSession } from '@/state/session';
import { apiBase } from './config';
import { geoHeaders } from './geo';
import { chosenLanguage, hydrateLanguage } from '@/i18n/language';
import { gateHeaders } from './sign';
import { queryClient } from './queryClient';

// Why the server refused (`reason`), in words. The first three mean the screen should not be there.
const GONE = ['switched_off', 'region_not_allowed', 'region_not_licensed'];
const REASONS: Record<string, string> = {
  switched_off: 'This is not available right now.',
  region_not_allowed: 'This is not available where you are.',
  region_not_licensed: 'This is not available where you are.',
  location_unknown: 'We could not confirm your location.',
  location_conflict: 'Your location details do not match.',
  verify_age: 'Age verification required',
  verify_identity: 'Identity verification required',
  self_excluded: 'Blocked by your self-exclusion.',
  sign_in: 'Sign in to continue.',
};
// Codes the server sends in place of a sentence.
const CODES: Record<string, string> = {
  client_not_allowed: 'This app could not be verified. Update the app or try again later.',
  access_blocked: 'Access from this account, device or network has been blocked. Contact support.',
  invite_required: 'This room is private. You need its invite code.',
  content_blocked: 'This breaks our community rules, so it was not sent. Change it and try again.',
  content_held_for_review: 'This needs a check by a moderator before it can appear. Change the wording, or try again later.',
  purchase_belongs_to_another_account: 'This purchase belongs to another Immerzap account. Sign in to that account, or contact support.',
  subscription_not_active: 'That subscription has ended.',
  pin_required: 'Enter your parental PIN again.',
  pin_incorrect: 'That PIN is not right.',
  pin_locked: 'Too many wrong PINs. Try again in 15 minutes.',
};

export class ApiError extends Error {
  constructor(public status: number, message: string, public detail?: unknown, public reason?: string, public feature?: string) {
    super(message);
    this.name = 'ApiError';
  }
  get featureDisabled() {
    return this.status === 403 && this.detail === 'feature_disabled';
  }
  /** Switched off or not allowed here: there is nothing the person can do on this screen. */
  get leaves() {
    return this.featureDisabled && (!this.reason || GONE.includes(this.reason));
  }
}

const store = Platform.OS === 'ios' ? 'apple' : Platform.OS === 'android' ? 'google' : 'web';
// Header values must be plain ASCII; device names often are not ("Sam’s iPhone").
const ascii = (s: string) => s.replace(/[’‘]/g, "'").replace(/[^\x20-\x7e]/g, '').slice(0, 64);
/** A browser has no device name: say which browser and system it is, so the server's device list is readable. */
function webName(): string {
  try {
    const ua = navigator.userAgent;
    const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
    return `${browser}${os ? ` on ${os}` : ''}`;
  } catch { return 'Web browser'; }
}
const deviceName = ascii(Platform.OS === 'web' ? webName() : Device.deviceName || Device.modelName || 'Phone') || 'Phone';
/** The computer, the TV and the headset have no phone to approve on: they are the ones that ask for one. The server reads this for cards, ads and approvals. */
export const deviceClass = (): string => (Platform.OS === 'web' ? 'desktop' : Platform.isTV ? 'tv' : 'phone');

function guestRegion(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.match(/-([A-Z]{2})\b/)?.[1];
  } catch {
    return undefined;
  }
}

/** The person's time zone and language, so the server can word and time things for them. */
function localeHeaders(): Record<string, string> {
  try {
    const o = Intl.DateTimeFormat().resolvedOptions();
    const lang = chosenLanguage() ?? o.locale;
    return { ...(o.timeZone ? { 'X-Timezone': o.timeZone } : {}), ...(lang ? { 'Accept-Language': lang } : {}) };
  } catch { return {}; }
}

export function clientHeaders(): Record<string, string> {
  const { deviceId, token, user } = getSession();
  const region = user?.region || guestRegion();
  return {
    Accept: 'application/json',
    'X-Device-Id': deviceId,
    'X-Device-Name': deviceName,
    'X-App-Platform': Platform.OS,
    'X-Device-Class': deviceClass(),
    'X-App-Store': store,
    'X-App-Version': Constants.expoConfig?.version ?? '0.1.0',
    'X-User-Tier': user?.tier ?? 'free',
    ...(region ? { 'X-User-Region': region } : {}),
    ...localeHeaders(),
    ...geoHeaders(),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export interface Request {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export async function api<T = unknown>(path: string, req: Request = {}, retried = false): Promise<T> {
  await Promise.all([hydrateSession(), hydrateLanguage()]);
  const base = apiBase();
  const url = path.startsWith('http') ? path : `${base}${path}`;
  // Server payloads carry absolute URLs; our headers and token only go to our own API.
  const own = url === base || url.startsWith(`${base}/`);
  const { token } = getSession();

  const method = req.method ?? (req.body === undefined ? 'GET' : 'POST');
  const body = req.body === undefined ? undefined : JSON.stringify(req.body);
  const res = await fetch(url, {
    method,
    signal: req.signal,
    headers: {
      ...(own ? clientHeaders() : { Accept: 'application/json' }),
      // The API's client gate: this app's key, and a signature of exactly what is sent.
      ...(own ? await gateHeaders(method, url, body) : {}),
      ...(req.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...req.headers,
    },
    body,
  });

  const text = await res.text().catch(() => '');
  let data: any;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }

  if (!res.ok) {
    // Briefly busy: the server says how long to wait. Reads try once more after that.
    const wait = Number(res.headers?.get?.('Retry-After'));
    if (res.status === 503 && !retried && method === 'GET' && wait > 0 && wait <= 15 && !req.signal?.aborted) {
      await new Promise(r => setTimeout(r, wait * 1000));
      return api<T>(path, req, true);
    }
    const detail = data?.detail;
    // 401 on a call that carried our token: this device has been signed out.
    if (res.status === 401 && own && token && token === getSession().token && !path.startsWith('/auth/signin')) {
      await endLocalSession();
    }
    const reason = typeof data?.reason === 'string' ? data.reason : undefined;
    const message =
      detail === 'feature_disabled' ? REASONS[reason ?? 'switched_off'] ?? REASONS.switched_off
      : typeof detail === 'string' ? CODES[detail] ?? detail
      : typeof detail?.message === 'string' ? detail.message
      : Array.isArray(detail) ? detail.map(d => d.msg).join(', ')
      : `Something went wrong (${res.status})`;
    const feature = typeof data?.feature === 'string' ? data.feature : undefined;
    const error = new ApiError(res.status, message, detail, reason, feature);
    // What the server offers has changed under us.
    if (error.featureDisabled) {
      queryClient.invalidateQueries({ queryKey: ['layout'] }).catch(() => undefined);
      queryClient.invalidateQueries({ queryKey: ['container'] }).catch(() => undefined);
    }
    if (reason) queryClient.invalidateQueries({ queryKey: ['access'] }).catch(() => undefined);
    throw error;
  }
  return data as T;
}
