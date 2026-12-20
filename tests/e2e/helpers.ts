/** Test-only server calls (e2e/local_api.py) and fresh accounts made through the app's own sign-up. */
import { api } from '@/api/http';
import { refreshAccount, signUp } from '@/auth/signIn';
import { endLocalSession, getSession, startSession } from '@/state/session';

const test = async <T = any>(path: string, body?: object): Promise<T> => {
  const res = await fetch(`http://127.0.0.1:8787/__test/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  if (!res.ok) throw new Error(`__test/${path}: ${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
};

export const put = (table: string, row: Record<string, unknown>) => test('put', { table, row });
export const update = (table: string, filter: object, changes: object) => test('update', { table, filter, changes });
export const rows = async (table: string, filter: object = {}) => (await test('read', { table, filter })).items;
export const otp = async (target: string) => (await test(`code?target=${encodeURIComponent(target)}`)).code as string;
export const enable = async (...features: string[]) => { for (const feature of features) await test('flag', { feature }); };

export const unique = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

export interface Account { userId: string; email: string; token: string; user: any }

/** Signs up and stays signed in as the new person. */
export async function newUser(name = 'Tester', adult = true): Promise<Account> {
  await endLocalSession();
  const email = `${name.toLowerCase()}.${unique()}@example.com`;
  await signUp(name, email, 'Correct-horse-battery-9', '1990-01-01');
  const { user, token } = getSession();
  if (adult) {
    await update('User', { user_id: user!.userId }, { age_verified: true });
    await refreshAccount();
  }
  return { userId: getSession().user!.userId, email, token: token!, user: getSession().user };
}

export const as = (who: Account) => startSession({ token: who.token, user: who.user });

/** The ApiError a call ends in; fails the test if the call succeeds. */
export async function refused(call: Promise<unknown>): Promise<{ status: number; message: string; reason?: string }> {
  try {
    await call;
  } catch (e: any) {
    return e;
  }
  throw new Error('Expected the server to refuse this');
}

export { api };
