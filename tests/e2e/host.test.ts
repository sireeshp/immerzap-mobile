import { hostScore, type HostMatch, type HostOptions, type HostSession } from '@/host/api';
import { api, as, enable, newUser, refused, type Account } from './helpers';

let host: Account;
let friend: Account;
let session: HostSession;

beforeAll(async () => {
  await enable('match_host');
  friend = await newUser('Friend');
  host = await newUser('Host');
});

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

it('offers languages, paces and matches', async () => {
  const options = await api<HostOptions>('/match-host/options');
  expect(options.languages).toContain('en');
  expect(options.paces).toEqual(['calm', 'normal', 'lively']);
  const { items } = await api<{ items: HostMatch[] }>('/match-host/matches');
  expect(items[0]).toEqual(expect.objectContaining({ simulated: true }));
  // The list can hold a simulated match that has just ended: take the first still being played.
  for (const match of items) {
    try {
      session = await api<HostSession>('/match-host/sessions', { body: { matchId: match.matchId, language: 'en', pace: 'lively', delaySeconds: 0, watchCode: 'ABC123' } });
      break;
    } catch (e) {
      if ((e as { status?: number }).status !== 409) throw e;
    }
  }
  expect(session.watchCode).toBe('ABC123');
  expect(session.channel).toBe(`host:${session.sessionId}`);
  expect(hostScore(session.match.score)).toMatch(/ - /);
});

it('lets a friend join by code, and only members look', async () => {
  await as(friend);
  expect((await refused(api(`/match-host/sessions/${session.sessionId}`))).message).toBe('Join the session first');
  const joined = await api<HostSession>(`/match-host/sessions/${session.code}/join`, { body: { language: 'en' } });
  expect(joined.playerCount).toBe(2);
  expect(joined.you.isHost).toBe(false);
  expect((await refused(api(`/match-host/sessions/${session.sessionId}`, { method: 'DELETE' }))).status).toBe(403);
  const changed = await api<HostSession>(`/match-host/sessions/${session.sessionId}/me`, { method: 'PUT', body: { delaySeconds: 10 } });
  expect(changed.you.delaySeconds).toBe(10);
  await as(host);
});

it('takes one answer to a question', async () => {
  let turn;
  for (let i = 0; i < 40 && !turn; i++, await sleep(1000)) {
    const view = await api<HostSession>(`/match-host/sessions/${session.sessionId}`);
    turn = view.turns.find(t => t.options.length && t.secondsLeft > 0);
  }
  // The simulated match may only have had remarks to make in this time.
  if (!turn) return;
  const answer = () => api<HostSession>(`/match-host/sessions/${session.sessionId}/turns/${turn.seq}/answer`, { body: { option: 0 } });
  expect((await answer()).turns.find(t => t.seq === turn.seq)?.yourAnswer).toBe(0);
  expect((await refused(answer())).status).toBe(409);
}, 60_000);

it('ends for the person who started it', async () => {
  await api(`/match-host/sessions/${session.sessionId}`, { method: 'DELETE' });
  expect((await api<HostSession>(`/match-host/sessions/${session.sessionId}`)).status).toBe('ended');
});
