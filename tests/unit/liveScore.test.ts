const mockStart = jest.fn((..._a: unknown[]) => Promise.resolve(true));
const mockEnd = jest.fn((_id: string) => Promise.resolve());
let mockTokenCb: ((e: { matchId: string; token: string }) => void) | undefined;
const mockApi = jest.fn((..._a: unknown[]) => Promise.resolve(undefined));

jest.mock('../../modules/match-activity', () => ({
  isSupported: () => true,
  start: (...a: unknown[]) => mockStart(...a),
  end: (id: string) => mockEnd(id),
  onToken: (cb: (e: { matchId: string; token: string }) => void) => { mockTokenCb = cb; return { remove: jest.fn() }; },
}));
jest.mock('@/api/http', () => ({ api: (...a: unknown[]) => mockApi(...a) }));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

import { activityState, startLiveScore, stopLiveScore } from '@/play/liveScore';

const live = { matchId: 'm 1', home: 'India', away: 'Australia', status: 'live' as const, score: { home: 2, away: 1 }, clock: '45\'', lastEvent: 'Goal' };

test('the match is described with the names the server uses for its updates', () => {
  expect(activityState(live)).toEqual({ home: 'India', away: 'Australia', homeScore: 2, awayScore: 1, clock: "45'", lastEvent: 'Goal', status: 'live' });
  expect(activityState({ ...live, status: 'finished' }).status).toBe('done');
  expect(activityState({ ...live, status: 'pre', score: undefined, clock: undefined, lastEvent: undefined })).toMatchObject({ status: 'pre', homeScore: 0, awayScore: 0, clock: null, lastEvent: null });
});

test('starting sends the match to the phone, and the activity token goes to the server', async () => {
  expect(await startLiveScore(live)).toBe(true);
  expect(mockStart).toHaveBeenCalledWith('m 1', expect.objectContaining({ homeScore: 2, status: 'live' }));
  mockTokenCb!({ matchId: 'm 1', token: 'abc123' });
  expect(mockApi).toHaveBeenCalledWith('/betting/matches/m%201/live-activity', { method: 'PUT', body: { token: 'abc123' } });
});

test('stopping ends it on the phone and tells the server', async () => {
  await stopLiveScore('m 1');
  expect(mockEnd).toHaveBeenCalledWith('m 1');
  expect(mockApi).toHaveBeenCalledWith('/betting/matches/m%201/live-activity', { method: 'DELETE' });
});

test('if the phone refuses, nothing is reported as running', async () => {
  mockStart.mockResolvedValueOnce(false);
  expect(await startLiveScore({ ...live, matchId: 'x' })).toBe(false);
});
