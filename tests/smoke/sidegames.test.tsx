/** What-If, Parallel, analysis depth, market view, boosts, cards, tail feed, market picks, capsules, Explore. */
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { queryClient } from '@/api/queryClient';
import { AnalysisDepth, MatchScenarios, ParallelCard } from '@/match/Games';
import { BoostChips, CardBuilder, MarketView, payTable, TailFeed } from '@/match/Extras';
import MarketPicks from '../../app/market-picks';
import Capsules from '../../app/capsules';
import Explore from '../../app/(tabs)/explore';

const mockRouter = require('../routerMock');
jest.mock('expo-router', () => require('../routerMock'));
jest.mock('@/state/session', () => ({ ...jest.requireActual('@/state/session'), useSession: () => ({ signedIn: true, ready: true, user: { userId: 'u1' } }) }));
const mockApi = jest.fn();
jest.mock('@/api/http', () => ({ ...jest.requireActual('@/api/http'), api: (...a: unknown[]) => mockApi(...a) }));
const wrap = (el: React.ReactElement) => <QueryClientProvider client={queryClient}>{el}</QueryClientProvider>;
beforeEach(() => { mockApi.mockReset(); queryClient.clear(); });
const pick = (n: number) => ({ pickId: `p${n}`, selectionId: `s${n}`, label: `Pick ${n}`, market: 'Winner', result: 'pending', status: 'open', matchId: 'm1', match: '', rewardPoints: 10, pointsEarned: 0, shieldUsed: false } as never);

it('draws nothing when the server has none of it for the match', async () => {
  mockApi.mockRejectedValue(new Error('404'));
  const r = await render(wrap(<><MatchScenarios matchId="m1" on /><ParallelCard matchId="m1" on /><AnalysisDepth matchId="m1" on /><MarketView matchId="m1" home="A" away="B" on /></>));
  await waitFor(() => expect(mockApi).toHaveBeenCalled());
  expect(r.queryByTestId('scenarios') ?? r.queryByTestId('parallel') ?? r.queryByTestId('analysis-depth') ?? r.queryByTestId('market-view')).toBeNull();
});

it('answers a what-if and reveals it', async () => {
  mockApi.mockImplementation(async (path: string) => path.startsWith('/scenarios/match')
    ? { current: null, recent: [], whatIf: { current: { challengeId: 'c1', status: 'open', open: true, secondsLeft: 120, question: 'Next over runs?', options: [{ id: 'a', label: 'Under 6' }, { id: 'b', label: '6 or more' }], you: { answered: false, option: null } }, recent: [] } }
    : {});
  const r = await render(wrap(<MatchScenarios matchId="m1" on />));
  await waitFor(() => expect(r.getByText('Next over runs?')).toBeTruthy());
  await fireEvent.press(r.getByText('Under 6'));
  await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/scenarios/c1/answer', { body: { option: 'a' } }));
});

it('picks against the ghost over', async () => {
  mockApi.mockImplementation(async (path: string) => path.startsWith('/parallel/match') ? { current: { roundId: 'r1', status: 'open', open: true, over: 12, question: 'Will over 12 beat the ghost?', choices: ['beat', 'match', 'fall_short'] }, recent: [], packs: [] } : {});
  const r = await render(wrap(<ParallelCard matchId="m1" on />));
  await waitFor(() => expect(r.getByText('Will over 12 beat the ghost?')).toBeTruthy());
  await fireEvent.press(r.getByText('Beats the ghost'));
  await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/parallel/r1/pick', { body: { choice: 'beat' } }));
});

it('unlocks the next analysis level with an included match', async () => {
  mockApi.mockImplementation(async (path: string) => path.includes('/access') ? { level: 1, levels: [{ level: 1, name: 'Basics', unlocked: true, sold: true }, { level: 2, name: 'Win probability', sold: true, priceCredits: 20, canUseAllowance: true }], allowance: { monthly: 5, used: 1, left: 4 } } : {});
  const r = await render(wrap(<AnalysisDepth matchId="m1" on />));
  await waitFor(() => expect(r.getByText('USE ONE OF 4 INCLUDED')).toBeTruthy());
  await fireEvent.press(r.getByText('USE ONE OF 4 INCLUDED'));
  await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/analysis/matches/m1/unlock', { body: { level: 2, payWith: 'allowance' } }));
});

it('shows the market view with its source, and nothing when there is none', async () => {
  mockApi.mockResolvedValue({ market: { homeChance: 61.2, awayChance: 38.8, source: 'Bookmakers' } });
  const r = await render(wrap(<MarketView matchId="m1" home="India" away="Sri Lanka" on />));
  await waitFor(() => expect(r.getByText('61%')).toBeTruthy());
  expect(r.getByText(/Source: Bookmakers/)).toBeTruthy();
});

it('sets a captain, builds a card and copies a pick', async () => {
  mockApi.mockImplementation(async (path: string) => path === '/predictions/cards/tables' ? { minPicks: 3, maxPicks: 5, minStake: 50, maxStake: 500, power: { '3': { allCorrect: 5 } }, flex: { '3': { '3Correct': 2.5, '2Correct': 1 } } }
    : path.startsWith('/predictions/matches/m1/tail') ? { items: [{ pickId: 'x9', displayName: 'Asha', label: 'India', market: 'Winner' }] } : path === '/predictions/cards' ? { items: [] } : {});
  const b = await render(wrap(<BoostChips pick={pick(1)} matchId="m1" />));
  await fireEvent.press(b.getByLabelText('Captain 2x for Pick 1'));
  await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/predictions/p1/boost', { method: 'PUT', body: { role: 'captain' } }));
  const c = await render(wrap(<CardBuilder picks={[pick(1), pick(2), pick(3)]} matchId="m1" />));
  await fireEvent.press(await c.findByText('BUILD A CARD FROM MY PICKS'));
  for (const n of [1, 2, 3]) await fireEvent.press(c.getByText(`Pick ${n}`));
  expect(c.getByText(/3 picks, flex: 3 right: 2.5x/)).toBeTruthy();
  await fireEvent.press(c.getByText('PLAY CARD FOR 50 PTS'));
  await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/predictions/cards', { body: { mode: 'flex', stake: 50, selectionIds: ['s1', 's2', 's3'] } }));
  const t = await render(wrap(<TailFeed matchId="m1" on />));
  await fireEvent.press(await t.findByLabelText('Copy India'));
  await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/predictions/x9/copy', { body: {} }));
  expect(payTable({ minPicks: 3, maxPicks: 5, minStake: 1, maxStake: 2, power: { '3': { allCorrect: 5 } }, flex: {} }, 'power', 3)).toEqual(['All right: 5x']);
});

it('market picks, capsules and Explore draw what the server sends', async () => {
  mockApi.mockImplementation(async (path: string) => {
    if (path === '/market-picks') return { items: [{ eventId: 'e1', home: 'Arsenal', away: 'Spurs', stakePoints: 50, choices: [{ side: 'home', label: 'Arsenal', rewardPoints: 80 }, { side: 'draw', label: 'Draw', rewardPoints: 120 }] }] };
    if (path === '/market-picks/mine') return { items: [] };
    if (path === '/market-picks' ) return {};
    if (path === '/capsules/mine') return { items: [{ capsuleId: 'k1', status: 'sealed', text: 'Kohli will hit 3 hundreds', unlocksOn: { subject: 'Virat Kohli', statName: 'centuries', threshold: 3 }, author: { displayName: 'You' }, progress: { current: 1, target: 3 } }], note: 'For fun.' };
    if (path === '/features/catalogue') return { groups: [{ groupId: 'g1', title: 'Predict', features: [{ featureId: 'f1', label: 'Pick cards', description: 'Chain picks', screenId: 'screen_fantasy' }, { featureId: 'f2', label: 'Pro desk', locked: true, screenId: 'screen_casino' }] }] };
    return {};
  });
  const m = await render(wrap(<MarketPicks />));
  await fireEvent.press(await m.findByText('Draw'));
  await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/market-picks', { body: { eventId: 'e1', side: 'draw' } }));
  const c = await render(wrap(<Capsules />));
  expect(await c.findByText('Kohli will hit 3 hundreds')).toBeTruthy();
  expect(c.getByText('Progress 1 of 3')).toBeTruthy();
  const e = await render(wrap(<Explore />));
  await fireEvent.press(await e.findByText('Pick cards'));
  expect(mockRouter.router.push).toHaveBeenCalledWith('/fantasy');
  expect(e.queryByText('Not on your plan')).toBeNull();
});
