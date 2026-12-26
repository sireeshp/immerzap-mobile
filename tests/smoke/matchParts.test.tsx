/** The match screen's parts, for any sport: the conversation, player comparison, upcoming countdown, a locked pick. */
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/api/queryClient';
import { LEGACY, type Experience } from '@/play/betMode';
import { AskAi } from '@/match/Chat';
import { Compare, Players } from '@/match/Sections';
import { ScorecardPanel } from '@/match/Scorecard';
import { BallCompare, OverByOver, PhaseAnalysis, SeriesLeaders } from '@/match/Live';
import { ScoreStrip } from '@/match/ScoreStrip';
import { Scoreboard } from '@/match/Scoreboard';
import { MatchTabs } from '@/match/Tabs';
import { Text } from 'react-native';
import { PickRail } from '@/match/PickRail';
import { BetSlip } from '@/play/BetSlip';
import { PickLocked } from '@/play/PickLocked';
import { showPicks } from '@/play/pickReceipt';
import type { MatchExperience } from '@/match/api';

jest.mock('expo-router', () => require('../routerMock'));
let mockExp: Experience;
jest.mock('@/play/betMode', () => ({ ...jest.requireActual('@/play/betMode'), useExperience: () => mockExp }));
jest.mock('@/state/session', () => ({ ...jest.requireActual('@/state/session'), getSession: () => ({ token: 't' }), useSession: () => ({ signedIn: true, user: { userId: 'u1' } }) }));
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

it('a comparison with no players and a list of rows renders instead of crashing', async () => {
  mockApi.mockImplementation(async (path: string) => (path === '/m1/cmp'
    ? { items: [{ comparisonId: 'o1', comparisonType: 'overs_compared', playerIds: [], filters: { window: 'overs 12-16' }, statistics: { rows: [{ team: 'Reds', overs: '12-16', runs: 43, wickets: 1, runRate: 8.6, label: 'Reds, overs 12-16' }] }, sampleWarning: null }] }
    : { players: [] }));
  const r = await render(wrap(<Compare data={base()} />));
  await waitFor(() => expect(r.getByText('Reds, overs 12-16')).toBeTruthy());
  expect(r.getByText(/43 runs/)).toBeTruthy();
});

it('first-innings overs show as cricket overs.balls, not a long decimal', async () => {
  const d = base({ match: { sport: 'cricket', title: 'A v B', status: 'live', teams: [{ teamId: 'a', side: 'home', name: 'A', shortName: 'A' }, { teamId: 'b', side: 'away', name: 'B', shortName: 'B' }] },
    scoreboard: { innings: 2, runs: 168, wickets: 5, target: 169, oversDisplay: '17.2', battingTeamId: 'b', firstInnings: { teamId: 'a', runs: 168, wickets: 5, legalBalls: 118 } } });
  const r = await render(<Scoreboard data={d} />);
  expect(r.getByText(/17\.2 overs/)).toBeTruthy();
  expect(r.getByText(/19\.4 ov/)).toBeTruthy();
  expect(r.queryByText(/17\.3333/)).toBeNull();
  // The batting side is the big score; the other innings is a single small line.
  expect(r.getByText(/BATTING · CHASING/)).toBeTruthy();
  expect(r.getAllByText(/168\/5/).length).toBe(2);
});

it('an upcoming match shows the countdown, not a score', async () => {
  const d = base({ match: { sport: 'football', title: 'Reds v Blues', status: 'upcoming', startsInSeconds: 2 * 86400 + 18 * 3600 + 20 * 60, teams: [{ teamId: 'r', side: 'home', name: 'Reds', shortName: 'RED' }, { teamId: 'b', side: 'away', name: 'Blues', shortName: 'BLU' }] } });
  const r = await render(<Scoreboard data={d} />);
  expect(r.getByText('Starts in')).toBeTruthy();
  expect(r.getByText('DAYS')).toBeTruthy();
  expect(r.getByText('18')).toBeTruthy();
});

it('a locked pick stays on screen with its reward, and Create a challenge is offered', async () => {
  await act(async () => { showPicks([{ pickId: 'k1', matchId: 'm1', match: 'Reds v Blues', market: 'Match winner', label: 'Reds', selectionId: 's', rewardPoints: 50, pointsEarned: 0, shieldUsed: false, status: 'open', result: 'pending', lockAt: new Date(Date.now() + 60000).toISOString() }]); });
  const r = await render(wrap(<PickLocked />));
  expect(r.getByText(/Reds/)).toBeTruthy();
  expect(r.getAllByText('+50 pts').length).toBeGreaterThan(0);
  expect(r.getByText('Create a challenge')).toBeTruthy();
  await act(async () => { showPicks(null); });
});

it('a first-innings side is not labelled as chasing', async () => {
  const d = base({ match: { sport: 'cricket', title: 'A v B', status: 'live', teams: [{ teamId: 'a', side: 'home', name: 'A', shortName: 'A' }, { teamId: 'b', side: 'away', name: 'B', shortName: 'B' }] },
    scoreboard: { innings: 1, runs: 90, wickets: 2, oversDisplay: '10.0', battingTeamId: 'a' } });
  const r = await render(<Scoreboard data={d} />);
  expect(r.getByText(/BATTING · INNINGS 1/)).toBeTruthy();
  expect(r.queryByText(/CHASING/)).toBeNull();
});

it('the scorecard lists batters in the order the server sends, with how they got out, extras, fall of wickets and bowling', async () => {
  mockApi.mockResolvedValue({ venue: { name: 'Kotambi Stadium', city: 'Vadodara' }, toss: null, innings: [{ inningsNo: 1, isCurrent: true, teamId: 'r', runs: 172, wickets: 7, oversDisplay: '18.3', runRate: 9.3,
    extras: { total: 7, wides: 5, legByes: 2 },
    batting: [{ playerId: 'a', displayName: 'Vaibhav S', status: 'out', dismissal: 'c Jay b Rath', runs: 26, balls: 11, fours: 3, sixes: 2, strikeRate: 236.36 }, { playerId: 'b', displayName: 'Ishan K', status: 'not_out', runs: 69, balls: 48, fours: 7, sixes: 1, strikeRate: 143.75, isKeeper: true }],
    yetToBat: [{ playerId: 'c', displayName: 'Arshdeep' }], fallOfWickets: [{ wicket: 1, runs: 30, displayName: 'Vaibhav S', oversDisplay: '2.2' }],
    bowling: [{ playerId: 'd', displayName: 'Nuwan T', oversDisplay: '4.0', maidens: 0, runs: 31, wickets: 2, economy: 7.75 }] }] });
  const r = await render(wrap(<ScorecardPanel data={base({ resources: { scorecard: '/m1/sc' } })} />));
  await waitFor(() => expect(r.getByText('c Jay b Rath')).toBeTruthy());
  expect(r.getByText('not out')).toBeTruthy();
  expect(r.getByText(/W 5, LB 2/)).toBeTruthy();
  expect(r.getByText(/Arshdeep/)).toBeTruthy();
  expect(r.getByText(/30\/1 \(Vaibhav S, 2.2 ov\)/)).toBeTruthy();
  expect(r.getByText('7.75')).toBeTruthy();
  expect(r.getByText(/Kotambi Stadium/)).toBeTruthy();
});

const NOW = { ball: 86, over: '14.2', difference: -15, text: 'At 14.2 overs India were 120/3; Sri Lanka are 105/4 (behind by 15).' };

it('the same-ball comparison draws both sides and says where the match stands', async () => {
  mockApi.mockResolvedValue({ sides: [{ side: 'home', teamId: 'i', name: 'India', color: '#5B8BFF' }, { side: 'away', teamId: 's', name: 'Sri Lanka', color: '#FF3B57' }],
    series: [{ ball: 1, over: '0.1', home: { runs: 1, wkts: 0 }, away: { runs: 0, wkts: 0 } }, { ball: 2, over: '0.2', home: { runs: 2, wkts: 0 }, away: null }], now: NOW, target: 192, maxOvers: 20 });
  const r = await render(wrap(<BallCompare data={base({ resources: { ballComparison: '/m1/bc' } })} />));
  await waitFor(() => expect(r.getByText(/behind by 15/)).toBeTruthy());
  expect(r.getByText(/15 runs behind at this ball/)).toBeTruthy();
  expect(r.getAllByText(/India/).length).toBeGreaterThan(0);
});

it('the same-ball chart gives the two sides different colours even when the server sends one colour for both', async () => {
  mockApi.mockResolvedValue({ sides: [{ side: 'home', teamId: 'i', name: 'India', color: '#5B8BFF' }, { side: 'away', teamId: 's', name: 'Sri Lanka', color: '#5b8bff' }],
    series: [{ ball: 1, over: '0.1', home: { runs: 1, wkts: 0 }, away: { runs: 0, wkts: 0 } }], now: NOW });
  const r = await render(wrap(<BallCompare data={base({ resources: { ballComparison: '/m1/bc' } })} />));
  await waitFor(() => expect(r.getByText(/● India/)).toBeTruthy());
  const colour = (t: RegExp) => (r.getByText(t).props.style as { color?: string }[]).flat().find(x => x && x.color)?.color;
  expect(colour(/● India/)).not.toEqual(colour(/● Sri Lanka/));
});

it('the analysis shows phases, the projection and the notes', async () => {
  mockApi.mockResolvedValue({ phases: [{ side: 'home', teamId: 'i', name: 'India', phases: [{ phase: 'Powerplay', fromOver: 1, toOver: 6, complete: true, runs: 55, wickets: 3, runRate: 9.2 }, { phase: 'Middle overs', fromOver: 7, toOver: 15, complete: false, runs: 70, wickets: 1, runRate: 7.8 }] }],
    projection: { runs: 188, low: 176, high: 199, atCurrentRate: 181 }, partnership: { runs: 4, balls: 4 }, insights: ['India scored faster in the powerplay.'], now: NOW });
  const r = await render(wrap(<PhaseAnalysis data={base({ resources: { analysis: '/m1/an' } })} />));
  await waitFor(() => expect(r.getByText('188')).toBeTruthy());
  expect(r.getByText(/Likely 176–199/)).toBeTruthy();
  expect(r.getByText(/55\/3 · RR 9.2/)).toBeTruthy();
  expect(r.getByText(/70\/1\*/)).toBeTruthy();
  expect(r.getByText(/powerplay/)).toBeTruthy();
});

it('series leaders list the top players for each measure', async () => {
  mockApi.mockResolvedValue({ matches: 1, leaders: { mostRuns: [{ playerId: 'a', displayName: 'Ishan K', runs: 71, matches: 1 }], mostWickets: [{ playerId: 'b', displayName: 'Nuwan T', wickets: 2, matches: 1 }] }, teamForm: [{ teamId: 'i', name: 'India', results: ['W', 'L'] }] });
  const r = await render(wrap(<SeriesLeaders data={base({ resources: { seriesStats: '/m1/ss' } })} />));
  await waitFor(() => expect(r.getByText(/Ishan K/)).toBeTruthy());
  expect(r.getByText(/71 runs/)).toBeTruthy();
  expect(r.getByText('Most wickets')).toBeTruthy();
  expect(r.getByText('W L')).toBeTruthy();
});

it('the new panels stay out of the way when the server does not list them', async () => {
  const r = await render(wrap(<><BallCompare data={base()} /><PhaseAnalysis data={base()} /><SeriesLeaders data={base()} /></>));
  expect(r.toJSON()).toBeNull();
});

it('after a refresh a placed pick is read back from the server and stays on screen', async () => {
  await act(async () => { showPicks(null); });
  mockApi.mockImplementation(async (path: string) => (path.startsWith('/predictions?status=pending&matchId=m1')
    ? { items: [{ pickId: 'k9', matchId: 'm1', match: 'Reds v Blues', market: 'Match winner', label: 'Blues', selectionId: 's2', rewardPoints: 50, pointsEarned: 0, shieldUsed: false, status: 'open', result: 'pending' }, { pickId: 'k8', matchId: 'm1', match: 'Reds v Blues', market: 'Old', label: 'Gone', selectionId: 's3', rewardPoints: 50, pointsEarned: 50, shieldUsed: false, status: 'won', result: 'correct' }] }
    : {}));
  const r = await render(wrap(<BetSlip matchId="m1" />));
  await waitFor(() => expect(r.getByText(/Blues/)).toBeTruthy());
  expect(r.queryByText(/Gone/)).toBeNull();
  // "Make another pick" puts it away until the next pick.
  await fireEvent.press(r.getByText('Make another pick'));
  await waitFor(() => expect(r.queryByText(/Blues/)).toBeNull());
  await act(async () => { showPicks(null); });
});

it('two balls in, the batters and the bowler show under the score, whatever the feed calls the batting role', async () => {
  const d = base({ match: { sport: 'cricket', title: 'India v SL', status: 'live', teams: [{ teamId: 'i', side: 'home', name: 'India', shortName: 'IND' }, { teamId: 's', side: 'away', name: 'Sri Lanka', shortName: 'SL' }] },
    scoreboard: { innings: 2, runs: 1, wickets: 0, oversDisplay: '0.2', target: 192, battingTeamId: 's', firstInnings: { runs: 191, wickets: 8, legalBalls: 120 } },
    currentPlayers: { strikerId: 'u', nonStrikerId: 'j', bowlerId: 'a', players: [
      { playerId: 'u', displayName: 'L Udara', teamId: 's', role: 'Batsman', battingStatus: 'at_crease', currentMatch: { runs: 1, balls: 2 } },
      { playerId: 'j', displayName: 'S Jayawardene', teamId: 's', role: 'Batsman', battingStatus: 'at_crease', currentMatch: { runs: 0, balls: 0 } },
      { playerId: 'a', displayName: 'A Singh', teamId: 'i', role: 'Bowler', currentMatch: { wickets: 0, runsConceded: 1, oversDisplay: '0.2' } }] } });
  const r = await render(<Scoreboard data={d} />);
  expect(r.getByText('IND bowling')).toBeTruthy();
  expect(r.getByText('SL batting')).toBeTruthy();
  expect(r.getByText(/L Udara/)).toBeTruthy();
  expect(r.getByText('1* (2)')).toBeTruthy();
  expect(r.getByText(/S Jayawardene/)).toBeTruthy();
  expect(r.getByText('0* (0)')).toBeTruthy();
  expect(r.getByText('A Singh')).toBeTruthy();
  expect(r.getByText('0/1 (0.2)')).toBeTruthy();
});

it('the live players table follows the server status, so only the side batting shows a batter at the crease', async () => {
  mockApi.mockResolvedValue({ players: [
    { playerId: 'a', displayName: 'Arshdeep Singh', teamId: 'i', role: 'Bowler', isActive: true, currentMatch: { runs: 2, balls: 2 } },
    { playerId: 'u', displayName: 'Lahiru Udara', teamId: 's', role: 'Batsman', battingStatus: 'at_crease', currentMatch: { runs: 1, balls: 2 } },
    { playerId: 'x', displayName: 'Kusal Mendis', teamId: 's', role: 'Batsman', battingStatus: 'yet_to_bat' }] });
  const d = base({ match: { sport: 'cricket', title: 'I v S', status: 'live', teams: [{ teamId: 'i', side: 'home', name: 'India', shortName: 'IND' }, { teamId: 's', side: 'away', name: 'Sri Lanka', shortName: 'SL' }] }, scoreboard: { battingTeamId: 's', runs: 1, wickets: 0 } });
  const r = await render(wrap(<Players data={d} />));
  await waitFor(() => expect(r.getByText(/Lahiru Udara \*/)).toBeTruthy());
  expect(r.getByText('Arshdeep Singh')).toBeTruthy();
  expect(r.getByText(/Yet to bat: Kusal Mendis/)).toBeTruthy();
});

const market = { marketKey: 'winner', name: 'Match winner', event: 'Who will win?', suspended: false, lockOptions: [], selections: [{ selectionId: 's1', label: 'Reds', odds: 2 }, { selectionId: 's2', label: 'Blues', odds: 2 }] };

it('tapping an option sends the pick at once, with no separate lock step', async () => {
  await act(async () => { showPicks(null); });
  mockApi.mockImplementation(async (path: string, init?: { body?: unknown }) => (path === '/predictions'
    ? { pickId: 'p1', matchId: 'm1', match: 'Reds v Blues', market: 'Match winner', label: 'Reds', selectionId: (init?.body as { selectionId: string }).selectionId, rewardPoints: 50, pointsEarned: 0, shieldUsed: false, status: 'open', result: 'pending' }
    : { items: [], shields: 0 }));
  const r = await render(wrap(<PickRail data={base({ markets: [market] })} />));
  await fireEvent.press(r.getByLabelText(/Reds/));
  await waitFor(() => expect(mockApi.mock.calls.some(c => c[0] === '/predictions' && (c[1] as { body: { selectionId: string } }).body.selectionId === 's1')).toBe(true));
  // The market moves to the Picked tab; its card is there.
  await waitFor(() => expect(r.getByText(/Picked \(1\)/)).toBeTruthy());
  await fireEvent.press(r.getByText(/Picked \(1\)/));
  await waitFor(() => expect(r.getByText('View my picks')).toBeTruthy());
  expect(r.queryByText('Make another pick')).toBeNull();
  expect(r.queryByText('Lock pick')).toBeNull();
  await act(async () => { showPicks(null); });
});

it('while the feed is delayed nothing can be picked, and the rail says why', async () => {
  await act(async () => { showPicks(null); });
  mockApi.mockResolvedValue({ items: [], shields: 0 });
  mockApi.mockClear();
  const r = await render(wrap(<PickRail data={base({ markets: [market], freshness: { label: 'Live data', source: 'feed', stale: true } })} />));
  expect(r.getByText(/feed is delayed/i)).toBeTruthy();
  await fireEvent.press(r.getByLabelText(/Reds/));
  expect(mockApi.mock.calls.some(c => c[0] === '/predictions')).toBe(false);
});

it('match tabs show one group at a time and leave out a tab with nothing in it', async () => {
  const r = await render(<MatchTabs tabs={[{ id: 'a', label: 'Analysis', nodes: [<Text key="1">analysis body</Text>] }, { id: 'b', label: 'Players', nodes: [<Text key="2">players body</Text>] }, { id: 'c', label: 'Empty', nodes: [] }]} />);
  expect(r.getByText('analysis body')).toBeTruthy();
  expect(r.queryByText('players body')).toBeNull();
  expect(r.queryByText('Empty')).toBeNull();
  await fireEvent.press(r.getByText('Players'));
  expect(r.getByText('players body')).toBeTruthy();
  expect(r.queryByText('analysis body')).toBeNull();
});

it('quick (flash) markets are shown as paused when the server says the feed is too old, and other markets stay open', async () => {
  await act(async () => { showPicks(null); });
  mockApi.mockResolvedValue({ items: [], shields: 0 });
  mockApi.mockClear();
  const flashM = { ...market, marketKey: 'next_ball', name: 'Next ball', flash: true, selections: [{ selectionId: 'f1', label: 'Wicket', odds: 3 }, { selectionId: 'f2', label: 'No wicket', odds: 1.2 }] };
  const r = await render(wrap(<PickRail data={base({ markets: [market, flashM], freshness: { label: 'Live data', source: 'feed', stale: false, quickMarketsPaused: true } })} />));
  expect(r.getByText(/Quick picks are paused/)).toBeTruthy();
  await fireEvent.press(r.getByLabelText(/^Wicket/));
  expect(mockApi.mock.calls.some(c => c[0] === '/predictions')).toBe(false);
  await fireEvent.press(r.getByLabelText(/^Reds/));
  await waitFor(() => expect(mockApi.mock.calls.some(c => c[0] === '/predictions')).toBe(true));
  await act(async () => { showPicks(null); });
});

const cricket = (extra: Record<string, unknown> = {}) => base({ match: { sport: 'cricket', title: 'I v S', status: 'live', teams: [{ teamId: 'i', side: 'home', name: 'India', shortName: 'IND' }, { teamId: 's', side: 'away', name: 'Sri Lanka', shortName: 'SL' }] },
  scoreboard: { innings: 2, runs: 27, wickets: 4, oversDisplay: '3.3', battingTeamId: 's', summary: 'Sri Lanka need 165 from 100 balls' }, ...extra });

it('the pinned score strip shows score, overs and the powerplay symbol while it is being played', async () => {
  mockApi.mockResolvedValue({ phases: [{ side: 'away', teamId: 's', name: 'Sri Lanka', phases: [{ phase: 'Powerplay', fromOver: 1, toOver: 6, complete: false, runs: 27, wickets: 4, runRate: 7.7 }, { phase: 'Middle overs', fromOver: 7, toOver: 15, complete: false, runs: 0, wickets: 0, runRate: 0 }] }] });
  const r = await render(wrap(<ScoreStrip data={cricket({ resources: { analysis: '/m1/an' } })} />));
  expect(r.getByText('SL 27/4')).toBeTruthy();
  expect(r.getByText('3.3 ov')).toBeTruthy();
  await waitFor(() => expect(r.getByText('PP')).toBeTruthy());
  expect(r.getByText(/need 165 from 100/)).toBeTruthy();
});

it('the score strip drops the powerplay symbol once the powerplay is over, and is empty before the start', async () => {
  mockApi.mockResolvedValue({ phases: [{ side: 'away', teamId: 's', name: 'Sri Lanka', phases: [{ phase: 'Powerplay', fromOver: 1, toOver: 6, complete: true, runs: 50, wickets: 1, runRate: 8.3 }, { phase: 'Middle overs', fromOver: 7, toOver: 15, complete: false, runs: 20, wickets: 0, runRate: 8 }] }] });
  const r = await render(wrap(<ScoreStrip data={cricket({ resources: { analysis: '/m1/an' } })} />));
  await waitFor(() => expect(mockApi).toHaveBeenCalled());
  expect(r.queryByText('PP')).toBeNull();
  const before = await render(wrap(<ScoreStrip data={cricket({ match: { sport: 'cricket', title: 'x', status: 'upcoming', teams: [] } })} />));
  expect(before.toJSON()).toBeNull();
});

it('picks stay listed under Picked after a refresh, including ones decided or whose market has moved on, and a picked market leaves the open list', async () => {
  const pick = (id: string, label: string, market: string, status: string, result: string, extra = {}) => ({ pickId: id, matchId: 'm1', match: 'Reds v Blues', market, label, selectionId: `m1|${id}|x`, rewardPoints: 50, pointsEarned: 0, shieldUsed: false, status, result, ...extra });
  mockApi.mockImplementation(async (path: string) => (path.startsWith('/predictions?status=pending&matchId=m1')
    ? { items: [pick('old', 'Blues', 'Match winner', 'open', 'pending')] }
    : path.startsWith('/predictions?matchId=m1')
      ? { items: [pick('old', 'Blues', 'Match winner', 'open', 'pending'), pick('gone', 'Over 7.5', 'Runs in over 3', 'won', 'correct', { pointsEarned: 50 }), pick('other', 'Elsewhere', 'Match winner', 'open', 'pending', { matchId: 'zz' })] }
      : { items: [], shields: 0 }));
  const r = await render(wrap(<PickRail data={base({ markets: [market] })} />));
  await waitFor(() => expect(r.getByText(/Picked \(2\)/)).toBeTruthy());
  // Blues was picked on the winner market, so that market is no longer offered on the open tab.
  expect(r.queryByLabelText(/Reds/)).toBeNull();
  await fireEvent.press(r.getByText(/Picked \(2\)/));
  expect(r.getByText('Blues')).toBeTruthy();
  expect(r.getByText('Over 7.5')).toBeTruthy();
  expect(r.queryByText('Elsewhere')).toBeNull();
});

it('over by over lists the AI read of each over, newest first, and stays out when the server has none', async () => {
  mockApi.mockResolvedValue({ overs: [{ over: 14, inningsNo: 2, teamId: 'r', runs: 9, wickets: 1, score: '93/2', tokens: ['1', '4', 'W', 'wd'], summary: 'A quiet over with one wicket.', highlights: ['Wicket: c X b Y'] }, { over: 13, runs: 6, summary: 'Steady.' }], source: 'Match feed' });
  const r = await render(wrap(<OverByOver data={base({ resources: { overSummaries: '/m1/ov' } })} />));
  await waitFor(() => expect(r.getByText('Over 14')).toBeTruthy());
  expect(r.getByText('A quiet over with one wicket.')).toBeTruthy();
  expect(r.getByText(/Wicket: c X b Y/)).toBeTruthy();
  expect(r.getByText('Over 13')).toBeTruthy();
  expect(r.getByText('wd')).toBeTruthy();
  const none = await render(wrap(<OverByOver data={base()} />));
  expect(none.toJSON()).toBeNull();
});

it('a completed match (the server says "completed", not "finished") shows the result and none of the live parts', async () => {
  const d = base({ match: { sport: 'cricket', title: 'A v B', status: 'completed', teams: [{ teamId: 'a', side: 'home', name: 'A', shortName: 'A' }, { teamId: 'b', side: 'away', name: 'B', shortName: 'B' }] },
    scoreboard: { innings: 2, runs: 161, wickets: 7, target: 192, oversDisplay: '20.0', battingTeamId: 'b', summary: 'A won by 30 runs', runsRequired: 31, ballsRemaining: 0, requiredRunRate: 0, currentRunRate: 8.05, lastSixBalls: ['0', '6'], firstInnings: { teamId: 'a', runs: 191, wickets: 8, legalBalls: 120 } } });
  const r = await render(<Scoreboard data={d} />);
  expect(r.getByText('A won by 30 runs')).toBeTruthy();
  expect(r.getByText('FULL TIME')).toBeTruthy();
  expect(r.queryByText('Need')).toBeNull();
  expect(r.queryByText('Required rate')).toBeNull();
  expect(r.queryByText('This over')).toBeNull();
  expect(r.queryByText(/CHASING/)).toBeNull();
});

it('a finished match celebrates the winner and shows the report, the series and this person\'s wrap-up', async () => {
  const { FinishedHero, MatchWrapup, ResultTab } = require('@/match/Result');
  const d = base({
    match: { sport: 'cricket', title: 'A v B', status: 'completed', teams: [{ teamId: 'a', side: 'home', name: 'India', shortName: 'IND' }, { teamId: 'b', side: 'away', name: 'Sri Lanka', shortName: 'SL' }] },
    scoreboard: { runs: 161, wickets: 7, battingTeamId: 'b', summary: 'India won by 30 runs', firstInnings: { runs: 191, wickets: 8, legalBalls: 120 } },
  });
  mockApi.mockImplementation(async (path: string) => {
    if (path === '/sports/matches/m1/state') return {
      winner: { side: 'home', teamId: 'a', name: 'India', color: '#5B8BFF', flagUrl: 'https://flagcdn.com/w320/in.png' },
      celebration: { outcome: 'win', winnerSide: 'home', headline: 'India win!', subheadline: 'India won by 30 runs', animation: 'confetti' },
      awards: { manOfTheMatch: { name: 'Ishan Kishan', team: 'India' } },
      series: { seriesId: 's1', name: 'SL tour of India', headline: 'India lead 2–0', nextMatch: { matchId: 'm2', title: '3rd T20I', home: { name: 'India', shortName: 'IND' }, away: { name: 'Sri Lanka', shortName: 'SL' }, venue: 'Pune' } },
    };
    if (path === '/sports/matches/m1/report') return { status: 'ready', generatedBy: 'ai', headline: 'Kishan sets up a win', summary: 'India made 191/8.', turningPoints: ['Sri Lanka lost four in the powerplay'], keyPerformers: [{ name: 'Ishan Kishan', team: 'India', note: '82 from 54' }], phases: [{ team: 'India', phases: [{ phase: 'Powerplay', runs: 55, wickets: 3, runRate: 9.17 }] }], boundaries: { India: { fours: 10, sixes: 11 } } };
    if (path === '/sports/series/s1') return { headline: 'India lead 2–0', tables: [], fixtures: { upcoming: [] } };
    if (path === '/predictions/matches/m1/wrapup') return {
      matchId: 'm1', settled: true, picks: 3, correct: 2, missed: 1, void: 0, open: 0, pointsWon: 100, pointsLost: 50, pointsNet: 50,
      bestPick: { pickId: 'p1', status: 'won', result: 'correct', label: 'India', market: 'Match winner', pointsEarned: 50 },
      matchLeaderboard: { players: 40, items: [{ rank: 1, userId: 'u9', displayName: 'Asha', pointsNet: 150, correctPicks: 3, picks: 3, accuracyPercent: 100, isCurrentUser: false }], me: { rank: 4, userId: 'u1', displayName: 'You', pointsNet: 50, correctPicks: 2, picks: 3, accuracyPercent: 67, isCurrentUser: true }, friends: [] },
      streak: 2, bestStreak: 5, shields: 1, totalPoints: 1200, badges: ['early_caller'],
      picksList: [{ pickId: 'p1', status: 'won', result: 'correct', label: 'India', market: 'Match winner', pointsEarned: 50 }],
    };
    return {};
  });
  const hero = await render(wrap(<FinishedHero data={d} />));
  await waitFor(() => expect(hero.getByText('India win!')).toBeTruthy());
  expect(hero.getByText('FULL TIME')).toBeTruthy();
  expect(hero.getByText('191/8')).toBeTruthy();
  expect(hero.getByText('161/7')).toBeTruthy();
  expect(hero.getByText('WON')).toBeTruthy();
  await waitFor(() => expect(hero.getByText('Ishan Kishan · India')).toBeTruthy());
  const res = await render(wrap(<ResultTab data={d} />));
  await waitFor(() => expect(res.getByText('Kishan sets up a win')).toBeTruthy());
  expect(res.getByText('Sri Lanka lost four in the powerplay')).toBeTruthy();
  await waitFor(() => expect(res.getByText('Next match')).toBeTruthy());
  expect(res.getByText('India lead 2–0')).toBeTruthy();
  const wrap2 = await render(wrap(<MatchWrapup data={d} />));
  await waitFor(() => expect(wrap2.getAllByText('+50').length).toBeGreaterThan(0));
  expect(wrap2.getByText('#4 of 40')).toBeTruthy();
  expect(wrap2.getByText('Asha')).toBeTruthy();
  expect(wrap2.getByText('early caller')).toBeTruthy();
});
