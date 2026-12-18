/** Sign up, sign in with email, Apple or Google, reset a password, and sign out. */
import * as AppleAuthentication from 'expo-apple-authentication';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { api } from '@/api/http';
import { endLocalSession, forgetResponses, getSession, startSession, updateUser, type User } from '@/state/session';

interface AuthResponse { token: string; userToken?: string; user: User }

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;
export const googleAvailable =
  !!extra.googleWebClientId && (Platform.OS === 'android' || (Platform.OS === 'ios' && !!extra.googleIosClientId));

const finish = async (path: string, body: object) => startSession(await api<AuthResponse>(path, { body }));

export const signInWithPassword = (email: string, password: string, code?: string) =>
  finish('/auth/signin', { email: email.trim(), password, ...(code ? { code } : {}) });

export const signUp = (displayName: string, email: string, password: string, dob: string) =>
  finish('/auth/signup', { displayName: displayName.trim(), email: email.trim(), password, dob });

/** The server answers the same whether or not the address has an account. */
export const startRecovery = (email: string) => api('/auth/recovery/start', { body: { email: email.trim() } });

/** Takes the emailed link, or just the code at the end of it. */
export const resetPassword = (linkOrCode: string, password: string) =>
  finish('/auth/recovery/reset', { token: linkOrCode.match(/token=([\w-]+)/)?.[1] ?? linkOrCode.trim(), password });

export async function signInWithApple() {
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
  });
  if (!credential.identityToken) throw new Error('Apple did not return a sign-in token');
  await finish('/auth/apple', { id_token: credential.identityToken });
}

/** Returns false if the person closed Google's sheet. */
export async function signInWithGoogle(): Promise<boolean> {
  // Loaded on use: the native module is absent until a client id is configured and the app rebuilt.
  const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId: extra.googleWebClientId, iosClientId: extra.googleIosClientId || undefined });
  await GoogleSignin.hasPlayServices();
  const result = await GoogleSignin.signIn();
  if (result.type !== 'success') return false;
  if (!result.data.idToken) throw new Error('Google did not return a sign-in token');
  await finish('/auth/google', { id_token: result.data.idToken });
  return true;
}

export async function signOut() {
  // Best effort: the tokens are dropped here even if the server cannot be reached.
  await api('/auth/signout', { method: 'POST' }).catch(() => undefined);
  await endLocalSession();
}

/** Re-reads the account (plan, age check). A signed-out device gets 401 here. */
export async function refreshAccount() {
  const before = getSession();
  if (!before.token) return;
  const { user } = await api<{ user: User }>('/auth/me');
  if (getSession().token !== before.token) return;
  await updateUser(user);
  if (user.tier !== before.user?.tier) forgetResponses();
}
