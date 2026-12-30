/** The same match card in Bet and in Predict: odds and stake only where the server says so. */
import { render } from '@testing-library/react-native';
import { BettingCard } from '@/components/BettingCard';
import { LEGACY, resultWords, type Experience } from '@/play/betMode';
import type { ContentItem } from '@/types/content';

jest.mock('expo-router', () => require('../routerMock'));
let mockExp: Experience;
jest.mock('@/play/betMode', () => ({ ...jest.requireActual('@/play/betMode'), useExperience: () => mockExp }));

const PREDICT: Experience = {
  ...LEGACY, legacy: false, mode: 'predict', showOdds: false, stakeInput: false, rewardPoints: 50,
  labels: { ...LEGACY.labels, tab: 'Predict', title: 'Predict', slip: 'Your pick', place: 'Lock pick', return: 'If correct', history: 'My picks', pending: 'Result pending', won: 'Correct', lost: 'Not this time' },
};
const BET: Experience = {
  ...LEGACY, legacy: false, money: true,
  labels: { ...LEGACY.labels, mode: 'bet', tab: 'Bet', title: 'Bet', slip: 'Bet slip', history: 'My bets', review: 'Review bet', place: 'Place bet', stake: 'Stake', return: 'Potential return', receiptTitle: 'Your bet is accepted', pending: 'Pending', won: 'Won', lost: 'Lost', walletTitle: 'Wallet', unit: 'chips', emptyHistory: 'No bets yet' },
};

const item: ContentItem = {
  contentId: 'bet_1', moduleId: 'bet_cricket', contentType: 'betting.event',
  info: {
    title: 'Adelaide Strikers vs Sydney Thunder', subtitle: 'Big Bash', badgeLabel: 'LIVE',
    betting: {
      matchId: 'abc~1', match: 'Adelaide Strikers vs Sydney Thunder', status: 'live', score: '97-0', clock: '11.5 ov',
      chipsNotice: 'Play chips — no cash value',
      markets: [
        { marketId: 'm1', selectionId: 's1', marketType: 'Match Winner', label: 'Adelaide Strikers', odds: '-244', decimalOdds: 1.41 },
        { marketId: 'm2', selectionId: 's2', marketType: 'Match Winner', label: 'Sydney Thunder', odds: '+187', decimalOdds: 2.87 },
        { marketId: 'm3', selectionId: 's3', marketType: 'Total 159.5', label: 'Over 159.5', odds: '-103', decimalOdds: 1.97 },
      ],
    },
  },
};

describe('betting card by mode', () => {
  it('Bet shows odds and no reward', async () => {
    mockExp = BET;
    const { getByText, queryByText } = await render(<BettingCard item={item} />);
    expect(getByText('-244')).toBeTruthy();
    expect(getByText('97-0 · 11.5 ov')).toBeTruthy();
    expect(queryByText(/pts/)).toBeNull();
    expect(queryByText('More picks')).toBeNull();
  });
  it('Predict hides odds, shows the reward and a way to more picks', async () => {
    mockExp = PREDICT;
    const { getByText, queryByText } = await render(<BettingCard item={item} />);
    expect(queryByText('-244')).toBeNull();
    expect(getByText('Adelaide Strikers')).toBeTruthy();
    expect(getByText('Match Winner')).toBeTruthy();
    expect(getByText('+50 pts')).toBeTruthy();
    expect(getByText('More picks')).toBeTruthy();
    expect(queryByText('Over 159.5')).toBeNull();
  });
  it('words the result from the server labels', () => {
    expect(resultWords(PREDICT.labels, 'correct')).toBe('Correct');
    expect(resultWords(PREDICT.labels, 'missed')).toBe('Not this time');
    expect(resultWords(PREDICT.labels, 'pending')).toBe('Result pending');
    expect(resultWords(BET.labels, 'won')).toBe('Won');
  });
});

import { BetSlip } from '@/play/BetSlip';
import { clearSlip, toggleLeg } from '@/play/betting';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/api/queryClient';

describe('slip by mode', () => {
  const leg = { selectionId: 's1', label: 'Harbour Kings', odds: 1.85, matchId: 'm', match: 'Northern Lions v Harbour Kings', market: 'Match winner' };
  const slip = () => <QueryClientProvider client={queryClient}><BetSlip /></QueryClientProvider>;
  afterEach(() => clearSlip());
  it('Bet: stake, odds and a Review button', async () => {
    mockExp = BET; toggleLeg(leg);
    const { getByText, getAllByText, queryByText } = await render(slip());
    expect(getAllByText('1.85').length).toBeGreaterThan(0);
    expect(getAllByText('Stake').length).toBeGreaterThan(0);
    expect(getByText('Review bet')).toBeTruthy();
    expect(queryByText(/pts/)).toBeNull();
  });
  it('Predict: your pick, the reward and Lock pick, no stake or odds', async () => {
    mockExp = PREDICT; toggleLeg(leg);
    const { getByText, queryByText } = await render(slip());
    expect(getByText('Your pick')).toBeTruthy();
    expect(getByText('+50 pts')).toBeTruthy();
    expect(getByText('Lock pick')).toBeTruthy();
    expect(queryByText('1.85')).toBeNull();
    expect(queryByText('Stake')).toBeNull();
  });
});

import { act } from '@testing-library/react-native';
import { BetHub } from '@/screens/BetHub';

describe('hub keeps its hooks when a pick is made', () => {
  afterEach(() => clearSlip());
  it('empty rail -> pick made while mounted does not break hook order', async () => {
    mockExp = PREDICT;
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    const modules = [{ moduleId: 'live', moduleType: 'BettingGrid', title: 'Live now', items: [item] }] as any;
    const { getByText, queryByText } = await render(<QueryClientProvider client={queryClient}><BetHub modules={modules} /></QueryClientProvider>);
    expect(queryByText('Lock pick')).toBeNull();
    await act(async () => { toggleLeg({ selectionId: 's1', label: 'Adelaide Strikers', odds: 1.41, matchId: 'abc~1', match: 'm', market: 'Match Winner' }); });
    expect(getByText('Lock pick')).toBeTruthy();
    expect(errors.mock.calls.flat().join(' ')).not.toMatch(/fewer hooks/);
    errors.mockRestore();
  });
});
