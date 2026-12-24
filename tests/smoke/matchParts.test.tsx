/** The match screen's parts, for any sport: the conversation, player comparison, upcoming countdown, a locked pick. */
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/api/queryClient';
import { LEGACY, type Experience } from '@/play/betMode';
import { AskAi } from '@/match/Chat';
import { Compare } from '@/match/Sections';
import { Scoreboard } from '@/match/Scoreboard';
import { PickLocked } from '@/play/PickLocked';
import { showPicks } from '@/play/pickReceipt';
import type { MatchExperience } from '@/match/api';

jest.mock('expo-router', () => require('../routerMock'));
let mockExp: Experience;
jest.mock('@/play/betMode', () => ({ ...jest.requireActual('@/play/betMode'), useExperience: () => mockExp }));
const mockApi = jest.fn();
jest.mock('@/api/http', () => ({ ...jest.requireActual('@/api/http'), api: (...a: unknown[]) => mockApi(...a) }));

const wrap = (el: React.ReactElement) => <QueryClientProvider client={queryClient}>{el}</QueryClientProvider>;
const base = (over: Record<string, unknown> = {}) => ({
  matchId: 'm1', revision: 1,
  experience: { money: false },
  match: { sport: 'football', title: 'Reds v Blues', status: 'live', teams: [{ teamId: 'r', side: 'home', name: 'Reds', shortName: 'RED' }, { teamId: 'b', side: 'away', name: 'Blues', shortName: 'BLU' }] },
  sections: [], markets: [],
  resources: { chat: '/m1/chat', ai: '/m1/ai', charts: '/m1/charts', comparisons: '/m1/cmp', players: '/m1/players' },
  ...over,
}) as unknown as MatchExperience;

beforeEach(() => {
  mockApi.mockReset(); queryClient.clear();
  mockExp = { ...LEGACY, legacy: false, mode: 'predict', money: false, rewardPoints: 50, capabilities: { createPrediction: true } };
});

it('Ask AI keeps a conversation: the question, the answer, its source and follow-ups', async () => {
  mockApi.mockImplementation(async (path: string) => {
    if (path === '/m1/chat') return { messageId: 'a', answer: 'Reds lead by a goal.', sources: [{ label: 'Match feed' }], followUpQuestions: ['Who scored?'] };
    return { insights: [], charts: [] };
  });
  const r = await render(wrap(<AskAi data={base()} />));
  await fireEvent.changeText(r.getByLabelText('Ask about this match'), 'Who is ahead?');
  await fireEvent.press(r.getByText('Send'));
  await waitFor(() => expect(r.getByText('Reds lead by a goal.')).toBeTruthy());
  expect(r.getByText('Who is ahead?')).toBeTruthy();
  expect(r.getByText(/Source: Match feed/)).toBeTruthy();
  expect(r.getByText('Who scored?')).toBeTruthy();
});

it('Ask AI shows a retry when the answer fails', async () => {
  mockApi.mockImplementation(async (path: string) => { if (path === '/m1/chat') throw new Error('down'); return { insights: [] }; });
  const r = await render(wrap(<AskAi data={base()} />));
  await fireEvent.changeText(r.getByLabelText('Ask about this match'), 'Any news?');
  await fireEvent.press(r.getByText('Send'));
  await waitFor(() => expect(r.getByText('Retry')).toBeTruthy());
});

it('compares two players from the pairs the server sends', async () => {
  mockApi.mockImplementation(async (path: string) => (path === '/m1/cmp'
    ? { items: [{ comparisonId: 'c1', comparisonType: 'x', playerIds: ['p1', 'p2'], statistics: { goalsLeft: 9, goalsRight: 6, meetings: 4 }, sampleWarning: 'Small sample' }] }
    : { players: [{ playerId: 'p1', displayName: 'Ada', teamId: 'r' }, { playerId: 'p2', displayName: 'Bo', teamId: 'b' }] }));
  const r = await render(wrap(<Compare data={base()} />));
  await waitFor(() => expect(r.getAllByText(/Ada v Bo/).length).toBeGreaterThan(0));
  expect(r.getByText('Small sample')).toBeTruthy();
  expect(r.getByText('Ask AI about this matchup')).toBeTruthy();
});

it('an upcoming match shows the countdown, not a score', async () => {
  const d = base({ match: { sport: 'football', title: 'Reds v Blues', status: 'upcoming', startsInSeconds: 2 * 86400 + 18 * 3600 + 20 * 60, teams: [{ teamId: 'r', side: 'home', name: 'Reds', shortName: 'RED' }, { teamId: 'b', side: 'away', name: 'Blues', shortName: 'BLU' }] } });
  const r = await render(<Scoreboard data={d} />);
  expect(r.getByText('Starts in')).toBeTruthy();
  expect(r.getByText('DAYS')).toBeTruthy();
  expect(r.getByText('18')).toBeTruthy();
});

it('a locked pick stays on screen with its reward, and Create prediction is offered', async () => {
  await act(async () => { showPicks([{ pickId: 'k1', matchId: 'm1', match: 'Reds v Blues', market: 'Match winner', label: 'Reds', selectionId: 's', rewardPoints: 50, pointsEarned: 0, shieldUsed: false, status: 'open', result: 'pending', lockAt: new Date(Date.now() + 60000).toISOString() }]); });
  const r = await render(<PickLocked />);
  expect(r.getByText(/Reds/)).toBeTruthy();
  expect(r.getAllByText('+50 pts').length).toBeGreaterThan(0);
  expect(r.getByText('Create prediction')).toBeTruthy();
  await act(async () => { showPicks(null); });
});
