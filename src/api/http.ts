/** Every API call goes through here: client headers, sign-in and errors. */
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { endLocalSession, getSession, hydrateSession } from '@/state/session';
import { apiBase } from './config';
import { queryClient } from './queryClient';

export class ApiError extends Error {
  constructor(public status: number, message: string, public detail?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
  get featureDisabled() {
    return this.status === 403 && this.detail === 'feature_disabled';
  }
}

const store = Platform.OS === 'ios' ? 'apple' : Platform.OS === 'android' ? 'google' : 'web';
// Header values must be plain ASCII; device names often are not ("Sam’s iPhone").
const ascii = (s: string) => s.replace(/[’‘]/g, "'").replace(/[^\x20-\x7e]/g, '').slice(0, 64);
const deviceName = ascii(Device.deviceName || Device.modelName || 'Phone') || 'Phone';

function guestRegion(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.match(/-([A-Z]{2})\b/)?.[1];
  } catch {
    return undefined;
  }
}

export function clientHeaders(): Record<string, string> {
  const { deviceId, token, user } = getSession();
  const region = user?.region || guestRegion();
  return {
    Accept: 'application/json',
    'X-Device-Id': deviceId,
    'X-Device-Name': deviceName,
    'X-App-Platform': Platform.OS,
    'X-App-Store': store,
    'X-App-Version': Constants.expoConfig?.version ?? '0.1.0',
    'X-User-Tier': user?.tier ?? 'free',
    ...(region ? { 'X-User-Region': region } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export interface Request {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export async function api<T = unknown>(path: string, req: Request = {}): Promise<T> {
  await hydrateSession();
  const base = apiBase();
  const url = path.startsWith('http') ? path : `${base}${path}`;
  // Server payloads carry absolute URLs; our headers and token only go to our own API.
  const own = url === base || url.startsWith(`${base}/`);
  const { token } = getSession();

  const res = await fetch(url, {
    method: req.method ?? (req.body === undefined ? 'GET' : 'POST'),
    signal: req.signal,
    headers: {
      ...(own ? clientHeaders() : { Accept: 'application/json' }),
      ...(req.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...req.headers,
    },
    body: req.body === undefined ? undefined : JSON.stringify(req.body),
  });

  const text = await res.text().catch(() => '');
  let data: any;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }

  if (!res.ok) {
    const detail = data?.detail;
    // 401 on a call that carried our token: this device has been signed out.
    if (res.status === 401 && own && token && token === getSession().token && !path.startsWith('/auth/signin')) {
      await endLocalSession();
    }
    const message =
      typeof detail === 'string' ? detail
      : typeof detail?.message === 'string' ? detail.message
      : Array.isArray(detail) ? detail.map(d => d.msg).join(', ')
      : `Something went wrong (${res.status})`;
    const error = new ApiError(res.status, message, detail);
    if (error.featureDisabled) queryClient.invalidateQueries({ queryKey: ['layout'] }).catch(() => undefined);
    throw error;
  }
  return data as T;
}
