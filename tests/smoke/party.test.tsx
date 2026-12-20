/** Starting a watch party, public or private, against the real API. */
import { Alert } from 'react-native';
import { startParty } from '@/watch/start';
import { newUser } from '../e2e/helpers';
import { router } from '../routerMock';

jest.mock('expo-router', () => require('../routerMock'));
jest.setTimeout(30_000);

const real = global.fetch;
const sent: Record<string, unknown>[] = [];
beforeAll(async () => {
  await newUser('Party');
  global.fetch = (async (url: any, init?: any) => {
    if (String(url).endsWith('/watch')) sent.push(JSON.parse(init.body));
    return real(url, init);
  }) as typeof fetch;
});
afterAll(() => { global.fetch = real; });

/** Starts a party and presses `button` in the question that comes up. */
async function choose(button: string, title = 'Final') {
  const asked = jest.spyOn(Alert, 'alert').mockImplementationOnce((_t, _m, buttons) => { buttons!.find(b => b.text === button)!.onPress?.(); });
  jest.clearAllMocks();
  startParty('c1', 'm1', title, 'Sam');
  return asked;
}
const until = async (check: () => void) => {
  for (let i = 0; ; i++) {
    try { return check(); } catch (e) { if (i > 200) throw e; await new Promise(done => setTimeout(done, 50)); }
  }
};

it('asks each time, and sends public only when chosen', async () => {
  await choose('Public party');
  await until(() => expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/watch\/\d{6}$/)));
  expect(sent.at(-1)!.public).toBe(true);
  await choose('Private party');
  await until(() => expect(router.push).toHaveBeenCalled());
  expect(sent.at(-1)!.public).toBe(false);
});

it('starts nothing on cancel', async () => {
  const before = sent.length;
  await choose('Cancel');
  expect(sent).toHaveLength(before);
});
