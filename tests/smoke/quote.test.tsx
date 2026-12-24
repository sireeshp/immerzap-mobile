/** The money bet: stake → price → confirm, a moved price asked again, and the phone approval. */
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/api/queryClient';
import { ApiError } from '@/api/http';
import { BetSlip } from '@/play/BetSlip';
import { clearSlip, toggleLeg } from '@/play/betting';
import { LEGACY, type Experience } from '@/play/betMode';
import { showReceipt } from '@/play/quote';

jest.mock('expo-router', () => require('../routerMock'));
jest.mock('@/state/session', () => ({ ...jest.requireActual('@/state/session'), useSession: () => ({ signedIn: true, user: { userId: 'u1' } }) }));
jest.mock('@/api/access', () => ({ ...jest.requireActual('@/api/access'), useNeedsCheck: () => false }));
const mockExp: Experience = { ...LEGACY, legacy: false, money: true, state: 'ok', contractEndpoints: { review: '/betting/quotes' } };
jest.mock('@/play/betMode', () => ({ ...jest.requireActual('@/play/betMode'), useExperience: () => mockExp }));
jest.mock('@/api/sse', () => ({ openStream: () => () => undefined }));
const mockApi = jest.fn();
jest.mock('@/api/http', () => ({ ...jest.requireActual('@/api/http'), api: (...a: unknown[]) => mockApi(...a) }));

const money = (n: number) => ({ amountMinor: n, currency: 'USD', formatted: `$${(n / 100).toFixed(2)}` });
const quote = (odds: string, id = 'quote_1', extra = {}) => ({
  quoteId: id, status: 'valid', matchId: 'm', market: 'Match winner', selection: 'Harbour Kings', selectionId: 's1', decimalOdds: odds,
  stake: money(1000), potentialReturn: money(Math.round(1000 * Number(odds))), expiresAt: new Date(Date.now() + 20_000).toISOString(), expiresInSeconds: 20,
  requiresConfirmation: true, requiresPhoneApproval: false, ...extra,
});
const receipt = { betId: 'b1', status: 'accepted', receiptNumber: 'IMZ-1', matchId: 'm', acceptedAt: '', market: 'Match winner', selection: 'Harbour Kings', acceptedOdds: '1.85', stake: money(1000), potentialReturn: money(1850), settlementStatus: 'pending' };
const leg = { selectionId: 's1', label: 'Harbour Kings', odds: 1.85, matchId: 'm', match: 'Lions v Kings', market: 'Match winner' };
const slip = () => <QueryClientProvider client={queryClient}><BetSlip /></QueryClientProvider>;
const account = { minStake: 100, maxStake: 500000, maxSelections: 8, currency: 'USD', balanceMinorUnits: 99999 };

beforeEach(() => { mockApi.mockReset(); clearSlip(); showReceipt(null); queryClient.clear(); });

async function toPrice(r: Awaited<ReturnType<typeof render>>) {
  await fireEvent.press(r.getByText('$10'));
  await fireEvent.press(r.getByText('Review bet'));
}

it('quotes, shows the price and confirms it with one key', async () => {
  toggleLeg(leg);
  mockApi.mockImplementation(async (path: string) => (path === '/betting/quotes' ? quote('1.85') : path === '/betting/bets' ? receipt : account));
  const r = await render(slip());
  await toPrice(r);
  await waitFor(() => expect(r.getByText('$18.50')).toBeTruthy());
  const quoteCall = mockApi.mock.calls.find(c => c[0] === '/betting/quotes')!;
  expect(quoteCall[1].body).toEqual({ selectionId: 's1', stake: { amountMinor: 1000, currency: 'USD' } });
  await fireEvent.press(r.getByText('Place bet'));
  const bet = mockApi.mock.calls.find(c => c[0] === '/betting/bets')![1].body;
  expect(bet).toMatchObject({ quoteId: 'quote_1', confirmed: true });
  expect(bet.idempotencyKey).toMatch(/^bet_[a-z0-9]+$/);
  await waitFor(() => expect(r.getByText('IMZ-1')).toBeTruthy());
});

it('shows a moved price and does not accept it for the person', async () => {
  toggleLeg(leg);
  mockApi.mockImplementation(async (path: string) => {
    if (path === '/betting/quotes') return quote('1.85');
    if (path === '/betting/bets') throw new ApiError(409, 'moved', { code: 'ODDS_CHANGED', previousOdds: '1.85', currentOdds: '1.80', newQuote: quote('1.80', 'quote_2') });
    return account;
  });
  const r = await render(slip());
  await toPrice(r);
  await fireEvent.press(r.getByText('Place bet'));
  await waitFor(() => expect(r.getByText(/moved from 1.85 to 1.80/)).toBeTruthy());
  expect(mockApi.mock.calls.filter(c => c[0] === '/betting/bets')).toHaveLength(1);
  mockApi.mockImplementation(async (path: string) => (path === '/betting/bets' ? { ...receipt, acceptedOdds: '1.80' } : account));
  await fireEvent.press(r.getByText('Place bet'));
  const second = mockApi.mock.calls.filter(c => c[0] === '/betting/bets').pop()![1].body;
  expect(second.quoteId).toBe('quote_2');
});

it('on a computer asks for the phone before confirming', async () => {
  toggleLeg(leg);
  mockApi.mockImplementation(async (path: string) => {
    if (path === '/betting/quotes') return quote('1.85', 'quote_3', { requiresPhoneApproval: true });
    if (path === '/approvals') return { approvalId: 'ap_1', purpose: 'bet_confirmation', status: 'waiting', expiresAt: new Date(Date.now() + 900_000).toISOString(), qrImageUrl: '/approvals/ap_1/qr?k=x' };
    return account;
  });
  const r = await render(slip());
  await toPrice(r);
  await fireEvent.press(r.getByText('Confirm on my phone'));
  await waitFor(() => expect(r.getByLabelText('Code to scan with your phone')).toBeTruthy());
  expect(mockApi.mock.calls.some(c => c[0] === '/betting/bets')).toBe(false);
  expect(mockApi.mock.calls.find(c => c[0] === '/approvals')![1].body).toMatchObject({ purpose: 'bet_confirmation', quoteId: 'quote_3' });
});

import { BettingCard } from '@/components/BettingCard';
import ApprovalScreen from '../../app/approvals/[id]';

it('the v2 match card shows both teams, the score and the server summary', async () => {
  const r = await render(<BettingCard item={{
    contentId: 'bet_x', contentType: 'betting.event',
    info: { title: 'Lions v Kings', badgeLabel: 'LIVE', betting: { matchId: 'm', status: 'live', lifecycle: 'live', summary: 'Harbour Kings need 37 from 22 balls', videoAvailable: true,
      teams: [{ name: 'Northern Lions', shortName: 'NL', score: '178/7', overs: '20.0' }, { name: 'Harbour Kings', shortName: 'HK', score: '142/4', overs: '16.2', isBatting: true }] } },
  }} />);
  expect(r.getByText('Northern Lions')).toBeTruthy();
  expect(r.getByText('178/7 (20.0)')).toBeTruthy();
  expect(r.getByText('Harbour Kings need 37 from 22 balls')).toBeTruthy();
});

it('the phone scans the code, shows the bet and approves it', async () => {
  require('../routerMock').route.params = { id: 'ap_9', code: 'c0de' };
  mockApi.mockImplementation(async (path: string) => (path.endsWith('/scan')
    ? { approvalId: 'ap_9', purpose: 'bet_confirmation', status: 'scanned', expiresAt: '', subject: { selection: 'Harbour Kings', market: 'Match winner', decimalOdds: '1.85', stakeMinor: 1000, currency: 'USD' } }
    : {}));
  const r = await render(<QueryClientProvider client={queryClient}><ApprovalScreen /></QueryClientProvider>);
  await waitFor(() => expect(r.getByText('Harbour Kings')).toBeTruthy());
  await fireEvent.press(r.getByText('APPROVE'));
  await waitFor(() => expect(r.getByText('Approved')).toBeTruthy());
  expect(mockApi.mock.calls.some(c => c[0] === '/approvals/ap_9/approve' && c[1].body.code === 'c0de')).toBe(true);
});
