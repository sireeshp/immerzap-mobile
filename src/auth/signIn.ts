/** Sign up, sign in with email, Apple or Google, reset a password, and sign out. */
import * as AppleAuthentication from 'expo-apple-authentication';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { api } from '@/api/http';
import { queryClient } from '@/api/queryClient';
import { redeemCreator, savedCreator } from '@/share/api';
import { forgetInvite, savedInvite } from './invite';
import { endLocalSession, forgetResponses, getSession, startSession, updateTokens, updateUser, type User } from '@/state/session';

interface AuthResponse { token: string; userToken?: string; user: User }

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;
export const googleAvailable =
  !!extra.googleWebClientId && (Platform.OS === 'android' || (Platform.OS === 'ios' && !!extra.googleIosClientId));

/**
 * Sign-ins and sign-ups carry the code of whoever invited this person, once; the server pays them when it counts.
 * Apple and Google sign-ins take no code: the code is claimed right after, which the server allows once, within a week of joining.
 */
const finish = async (path: string, body: object, social = false) => {
  const inviteCode = await savedInvite();
  const creatorCode = await savedCreator();
  const r = await api<AuthResponse>(path, { body: { ...body, ...(inviteCode && !social ? { inviteCode } : {}), ...(creatorCode && !social ? { creatorCode } : {}) } });
  await startSession(r);
  // A creator's code from the link that brought this person: the first one sticks.
  redeemCreator().catch(() => undefined);
  if (inviteCode) {
    if (social) await api('/invites/claim', { body: { code: inviteCode } }).catch(() => undefined);
    await forgetInvite();
  }
};

export const signInWithPassword = (email: string, password: string, code?: string, method?: string) =>
  finish('/auth/signin', { email: email.trim(), password, ...(code ? { code } : {}), ...(code && method ? { method } : {}) });

export interface SecondStep { type: 'totp' | 'sms' | 'email' | 'passkey' | 'recovery'; hint?: string }
/** The ways this account can pass its second step, after the password was right. */
export const secondSteps = (email: string, password: string) =>
  api<{ required?: boolean; methods: SecondStep[] }>('/auth/2fa/methods', { body: { email: email.trim(), password } });
/** Sends a code by text or email. The answer says where, with part hidden. */
export const sendSecondCode = (email: string, password: string, method: 'sms' | 'email') =>
  api<{ sentTo?: string }>('/auth/2fa/send', { body: { email: email.trim(), password, method } });

export const signUp = (displayName: string, email: string, password: string, dob: string) =>
  finish('/auth/signup', { displayName: displayName.trim(), email: email.trim(), password, dob });

/** The server answers the same whether or not the address has an account. */
export const startRecovery = (email: string) => api('/auth/recovery/start', { body: { email: email.trim() } });

const tokenIn = (link: string) => link.match(/token=([\w-]+)/)?.[1] ?? link.trim();

/** Takes the emailed link, or just the code at the end of it. */
export const resetPassword = (linkOrCode: string, password: string) =>
  finish('/auth/recovery/reset', { token: tokenIn(linkOrCode), password });

export async function appleToken(): Promise<string> {
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
  });
  if (!credential.identityToken) throw new Error('Apple did not return a sign-in token');
  return credential.identityToken;
}

export const signInWithApple = async () => finish('/auth/apple', { id_token: await appleToken() }, true);

/** Null if the person closed Google's sheet. */
export async function googleToken(): Promise<string | null> {
  // Loaded on use: the native module is absent until a client id is configured and the app rebuilt.
  const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId: extra.googleWebClientId, iosClientId: extra.googleIosClientId || undefined });
  await GoogleSignin.hasPlayServices();
  const result = await GoogleSignin.signIn();
  if (result.type !== 'success') return null;
  if (!result.data.idToken) throw new Error('Google did not return a sign-in token');
  return result.data.idToken;
}

export async function signInWithGoogle(): Promise<void> {
  const token = await googleToken();
  if (token) await finish('/auth/google', { id_token: token }, true);
}

/** Sign in with a 6-digit code sent to an email address or phone. */
export const startCode = (target: string) => api<{ challengeId: string }>('/auth/otp/start', { body: { target: target.trim(), purpose: 'signin' } });
export const signInWithCode = (challengeId: string, code: string) => finish('/auth/verify', { challengeId, code });

/** Sign in with an emailed link. The server answers the same whether or not the address has an account. */
export const sendMagicLink = (email: string) => api('/auth/magic-link', { body: { email: email.trim() } });
export const signInWithLink = (linkOrToken: string) => finish('/auth/magic-link/consume', { token: tokenIn(linkOrToken) });

export async function signOut() {
  // While still signed in: stop the server sending this account's alerts to this phone.
  await api(`/me/push-tokens?device_id=${encodeURIComponent(getSession().deviceId)}`, { method: 'DELETE' }).catch(() => undefined);
  // Best effort: the tokens are dropped here even if the server cannot be reached.
  await api('/auth/signout', { method: 'POST' }).catch(() => undefined);
  await endLocalSession();
}

const RENEWED_KEY = 'immerzap_renewed_at';
let renewing: Promise<void> | null = null;

/** Swaps the token for a fresh one, at most once a day (remembered across page loads), so a phone in use stays signed in. */
export function renewSignIn(): Promise<void> {
  renewing ??= (async () => {
    const { token } = getSession();
    if (!token) return;
    const last = Number(await SecureStore.getItemAsync(RENEWED_KEY).catch(() => null)) || 0;
    if (Date.now() - last < 24 * 60 * 60 * 1000) return;
    const fresh = await api<{ token: string; userToken?: string }>('/auth/refresh', { method: 'POST' });
    if (getSession().token !== token) return;
    await SecureStore.setItemAsync(RENEWED_KEY, String(Date.now())).catch(() => undefined);
    await updateTokens(fresh.token, fresh.userToken ?? null);
  })().finally(() => { renewing = null; });
  return renewing;
}

/** Re-reads the account (plan, age check). A signed-out device gets 401 here. */
let reading: Promise<void> | null = null;
let readAt = 0;
export function refreshAccount(maxAgeMs = 0): Promise<void> {
  // Calls made together share one request; a caller that can live with a recent answer says how recent.
  if (reading) return reading;
  if (Date.now() - readAt < maxAgeMs) return Promise.resolve();
  reading = readAccount().then(() => { readAt = Date.now(); }).finally(() => { reading = null; });
  return reading;
}

async function readAccount() {
  const before = getSession();
  if (!before.token) return;
  const { user } = await api<{ user: User }>('/auth/me');
  if (getSession().token !== before.token) return;
  await updateUser(user);
  if (user.tier !== before.user?.tier) forgetResponses();
  else if (user.age_verified !== before.user?.age_verified) await queryClient.invalidateQueries({ queryKey: ['access'] });
}
