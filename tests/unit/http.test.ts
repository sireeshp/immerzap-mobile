import { api, ApiError } from '@/api/http';
import { getSession, hydrateSession, startSession } from '@/state/session';

const reply = (status: number, body: unknown) =>
  jest.fn(async (..._: [string, any]) => ({ ok: status < 300, status, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) }));
const use = (fetch: ReturnType<typeof reply>) => { global.fetch = fetch as never; return fetch; };
const failure = async (status: number, body: unknown) => {
  use(reply(status, body));
  return api('/x').then(() => { throw new Error('should fail'); }, e => e as ApiError);
};

beforeEach(async () => { await hydrateSession(); });

it('sends who is asking to our API only', async () => {
  await startSession({ token: 't1', user: { userId: 'u', tier: 'plus' } });
  const fetch = use(reply(200, {}));
  await api('/me');
  expect(fetch.mock.calls[0][1].headers).toEqual(expect.objectContaining({ Authorization: 'Bearer t1', 'X-User-Tier': 'plus' }));
  await api('https://elsewhere.example/thing');
  expect(fetch.mock.calls[1][1].headers).not.toHaveProperty('Authorization');
});

it('uses GET without a body and POST with one', async () => {
  const fetch = use(reply(200, {}));
  await api('/a');
  await api('/a', { body: { x: 1 } });
  expect(fetch.mock.calls.map(c => c[1].method)).toEqual(['GET', 'POST']);
});

it('puts the server’s refusal into words', async () => {
  expect((await failure(403, { detail: 'feature_disabled', reason: 'region_not_allowed' })).message).toBe('This is not available where you are.');
  expect((await failure(403, { detail: 'feature_disabled', reason: 'region_not_allowed' })).leaves).toBe(true);
  expect((await failure(403, { detail: 'feature_disabled', reason: 'verify_age' })).leaves).toBe(false);
  expect((await failure(409, { detail: 'subscription_not_active' })).message).toBe('That subscription has ended.');
  expect((await failure(422, { detail: [{ msg: 'bad email' }] })).message).toBe('bad email');
  expect((await failure(502, '<html>')).message).toBe('Something went wrong (502)');
});

it('signs this device out when its token is refused', async () => {
  await startSession({ token: 't2', user: { userId: 'u' } });
  await failure(401, { detail: 'Authentication required' });
  expect(getSession().token).toBeNull();
});
