/** The Predict screens: a challenge accepted with an answer, community answers, the board, badges and the wallet. */
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/api/queryClient';
import { LEGACY, type Experience } from '@/play/betMode';
import Challenges from '../../app/predict/challenges';
import Leaderboard from '../../app/predict/leaderboard';
import Achievements from '../../app/predict/achievements';
import Wallet from '../../app/betting/wallet';
import { MatchCommunity, MatchFriends } from '@/match/Social';

jest.mock('expo-router', () => require('../routerMock'));
jest.mock('@/state/session', () => ({ ...jest.requireActual('@/state/session'), useSession: () => ({ signedIn: true, user: { userId: 'u1' } }) }));
let mockExp: Experience;
jest.mock('@/play/betMode', () => ({ ...jest.requireActual('@/play/betMode'), useExperience: () => mockExp }));
const mockApi = jest.fn();
jest.mock('@/api/http', () => ({ ...jest.requireActual('@/api/http'), api: (...a: unknown[]) => mockApi(...a) }));

const wrap = (el: React.ReactElement) => <QueryClientProvider client={queryClient}>{el}</QueryClientProvider>;
beforeEach(() => {
  mockApi.mockReset(); queryClient.clear();
  mockExp = { ...LEGACY, legacy: false, mode: 'predict', money: false, capabilities: { challengeFriends: true, communityPredictions: true, leaderboards: true, badges: true } };
});

it('accepts a challenge with the chosen answer', async () => {
  mockApi.mockImplementation(async (path: string) => (path === '/predictions/challenges'
    ? { items: [{ challengeId: 'ch1', predictionId: 'p1', question: 'Will Hale score 50?', status: 'pending', actions: ['accept', 'decline'], options: [{ optionId: 'yes', label: 'Yes' }, { optionId: 'no', label: 'No' }] }] }
    : {}));
  const r = await render(wrap(<Challenges />));
  await waitFor(() => expect(r.getByText('Will Hale score 50?')).toBeTruthy());
  await fireEvent.press(r.getByText('Yes'));
  await fireEvent.press(r.getByText('ACCEPT'));
  await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/predictions/challenges/ch1/accept', { body: { optionId: 'yes' } }));
});

it('lists the board with the current person marked', async () => {
  mockApi.mockResolvedValue({ title: 'Weekly', items: [{ rank: 1, userId: 'a', displayName: 'Asha', points: 1200 }, { rank: 2, userId: 'u1', displayName: 'You', points: 900, isCurrentUser: true }] });
  const board = await render(wrap(<Leaderboard />));
  await waitFor(() => expect(board.getByText('Asha')).toBeTruthy());
  expect(board.getByText('900 pts')).toBeTruthy();
});

it('shows badges with progress', async () => {
  mockApi.mockResolvedValue({ badges: [{ badgeId: 'x', name: 'Hot streak', status: 'in_progress', progress: { current: 3, target: 5 } }], shields: [], protection: { available: 1, max: 3 } });
  const badges = await render(wrap(<Achievements />));
  await waitFor(() => expect(badges.getByText('Hot streak')).toBeTruthy());
  expect(badges.getByText('3 of 5')).toBeTruthy();
});

it('shows the wallet in points and what moved it', async () => {
  mockApi.mockResolvedValue({ type: 'points', balance: { available: 2450, unit: 'pts', pending: 50 }, transactions: [{ transactionId: 't1', type: 'reward', direction: 'in', value: 50, description: 'Correct pick', createdAt: '2026-12-23T10:00:00Z', status: 'completed' }] });
  const r = await render(wrap(<Wallet />));
  await waitFor(() => expect(r.getByText('2,450 pts')).toBeTruthy());
  expect(r.getByText('Correct pick')).toBeTruthy();
  expect(r.getByText('+50 pts')).toBeTruthy();
});

it('shows nothing of the social side in Bet mode', async () => {
  mockExp = { ...mockExp, mode: 'bet', money: true, capabilities: { challengeFriends: false, communityPredictions: false, leaderboards: false, badges: false } };
  mockApi.mockResolvedValue({});
  const r = await render(wrap(<><MatchFriends data={{ matchId: 'm' } as any} /><MatchCommunity data={{ matchId: 'm' } as any} /></>));
  expect(r.toJSON()).toBeNull();
  expect(mockApi).not.toHaveBeenCalled();
});
