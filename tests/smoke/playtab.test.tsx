/** The Play tab: what to do now, the stream dropdown, AI rooms with their badge, and what you have going on. */
import { fireEvent, render } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/api/queryClient';
import { PlayTab } from '@/match/Play';
import type { MatchExperience } from '@/match/api';

jest.mock('expo-router', () => require('../routerMock'));
jest.mock('@/state/session', () => ({ ...jest.requireActual('@/state/session'), useSession: () => ({ signedIn: true, user: { userId: 'u1' } }) }));
const mockApi = jest.fn();
jest.mock('@/api/http', () => ({ ...jest.requireActual('@/api/http'), api: (...a: unknown[]) => mockApi(...a) }));

const data = {
  matchId: 'm1', revision: 1, resources: {}, match: { sport: 'generic', status: 'live', teams: [] }, experience: {},
  play: {
    guide: { phase: 'during', current: [
      { id: 'room', kind: 'collect', label: 'Start a room', why: 'Watch with friends', call: { method: 'POST', route: '/fanrooms' }, fields: ['name'] },
      { id: 'fantasy', kind: 'allow', label: 'Fantasy', feature: 'fantasy', opens: 'until the squads are announced' },
    ] },
    streamPicker: { defaultId: 'a', options: [{ id: 'a', kind: 'embed', label: 'Official stream', official: true, platform: 'twitch', embed: { type: 'twitch', playerUrl: 'https://player.twitch.tv/?channel=x' } }, { id: 'b', kind: 'embed', label: 'Fan stream', platform: 'youtube' }] },
    aiRooms: [{ roomId: 'r1', name: 'Nova (AI)', members: 12, code: 'ABC123' }],
    mine: { picks: { count: 2, items: [{ id: 'p', title: 'Winner: Morningstar' }] }, rooms: { count: 0, items: [] } },
  },
} as unknown as MatchExperience;

it('draws the guide, the dropdown, the AI badge and My play', async () => {
  queryClient.clear(); mockApi.mockReset();
  const r = await render(<QueryClientProvider client={queryClient}><PlayTab data={data} /></QueryClientProvider>);
  expect(r.getByText('Right now')).toBeTruthy();
  expect(r.getByText('Start a room')).toBeTruthy();
  expect(r.getByText('Opens when the squads are announced')).toBeTruthy();
  expect(r.getAllByText('Official stream').length).toBeGreaterThan(0);
  await fireEvent.press(r.getAllByText('Official stream')[0]!);
  expect(r.getByText('Fan stream')).toBeTruthy();
  expect(r.getByText('AI ROOM')).toBeTruthy();
  expect(r.getByText('Nova (AI)')).toBeTruthy();
  expect(r.getByText('My play')).toBeTruthy();
  expect(r.getByText('Picks · 2')).toBeTruthy();
  expect(r.queryByText('Rooms · 0')).toBeNull();
});
