/** Shared links, win cards and creator watch-along rooms. */
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { queryClient } from '@/api/queryClient';
import { landOn } from '@/share/api';
import { savedInvite } from '@/auth/invite';
import JoinRoom from '../../app/fanroom/join';
import CreatorEarnings from '../../app/creator/earnings';
import { MatchWrapup } from '@/match/Result';
import type { MatchExperience } from '@/match/api';

jest.mock('expo-router', () => require('../routerMock'));
jest.mock('@/state/session', () => ({ ...jest.requireActual('@/state/session'), useSession: () => ({ signedIn: true, ready: true, user: { userId: 'u1' } }) }));
const mockApi = jest.fn();
jest.mock('@/api/http', () => ({ ...jest.requireActual('@/api/http'), api: (...a: unknown[]) => mockApi(...a) }));
const wrap = (el: React.ReactElement) => <QueryClientProvider client={queryClient}>{el}</QueryClientProvider>;
beforeEach(() => { mockApi.mockReset(); queryClient.clear(); });

it('a shared link remembers who sent it and opens the right screen', async () => {
  const base = { code: 'x1', title: 't', description: 'd', url: 'u', inviteCode: 'ASHA10', creatorCode: null };
  expect(await landOn({ ...base, kind: 'match', targetId: 'm 1' })).toBe('/match/m%201');
  expect(await savedInvite()).toBe('ASHA10');
  expect(await landOn({ ...base, kind: 'room', targetId: 'r1', roomCode: 'ABC123' })).toBe('/fanroom/join?code=ABC123');
  expect(await landOn({ ...base, kind: 'challenge', targetId: 'c1' })).toBe('/predict/community');
});

it('a watch-along room shows its host and members before you join, then joins by code', async () => {
  require('../routerMock').route.params = { code: 'ABC123' };
  mockApi.mockImplementation(async (path: string) => {
    if (path === '/fanrooms/code/ABC123') return { roomId: 'r1', name: 'Rahul Live', tagline: 'Fourth T20 with me', hostName: 'Rahul', members: 42, brand: { color: '#FF8A3D' } };
    if (path === '/fanrooms/join') return { roomId: 'r1' };
    return { items: [] };
  });
  const r = await render(wrap(<JoinRoom />));
  await waitFor(() => expect(r.getByText('Rahul Live')).toBeTruthy());
  expect(r.getByText(/Hosted by Rahul · 42 in the room/)).toBeTruthy();
  await fireEvent.press(r.getByText('JOIN ROOM'));
  await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/fanrooms/join', { body: { code: 'ABC123' } }));
  require('../routerMock').route.params = {};
});

it('after a win the wrap-up offers a share card made by the server', async () => {
  const d = { matchId: 'm1' } as unknown as MatchExperience;
  mockApi.mockImplementation(async (path: string) => {
    if (path === '/predictions/matches/m1/wrapup') return { matchId: 'm1', settled: true, picks: 2, correct: 2, missed: 0, void: 0, open: 0, pointsWon: 100, pointsLost: 0, pointsNet: 100, streak: 4, picksList: [] };
    if (path === '/receipts') return { receiptId: 'rc1', kind: 'match', headline: 'Called it: +100 points', stats: {}, images: { story: 'https://api/receipts/rc1.png?size=story', square: '', og: '' }, link: { code: 'a', url: 'https://immerzap.com/l/a', text: 'Look', share: { whatsapp: 'https://wa.me/?text=x', telegram: '', sms: '', x: '', copy: 'Look https://immerzap.com/l/a' } } };
    return {};
  });
  const r = await render(wrap(<MatchWrapup data={d} />));
  await waitFor(() => expect(r.getByText('MAKE MY WIN CARD')).toBeTruthy());
  expect(r.getByText('SHARE MY 4-WIN STREAK')).toBeTruthy();
  await fireEvent.press(r.getByText('MAKE MY WIN CARD'));
  await waitFor(() => expect(r.getByText('Called it: +100 points')).toBeTruthy());
  expect(mockApi).toHaveBeenCalledWith('/receipts', { body: { kind: 'match', refId: 'm1' } });
  expect(r.getByText('WhatsApp')).toBeTruthy();
});

it('a creator sees their code, the share they earn, their balance, and can withdraw what is ready', async () => {
  mockApi.mockImplementation(async (path: string, opt?: { body?: unknown }) => {
    if (path === '/creators/code') return { code: 'RAHUL', sharePercent: 40, active: true, fans: 12, link: 'https://immerzap.com/join?creator=RAHUL', sales: { fans: 12, sales: 3, grossMinor: 30000, earnedMinor: 12000 } };
    if (path === '/creators/earnings') return { balance: { pendingMinor: 4000, availableMinor: 8000, requestedMinor: 0, paidMinor: 0, currency: 'USD', minPayoutMinor: 2500, sharePercent: 40 }, items: [{ id: 'e1', source: 'sale', purpose: 'vip_pass', creator_minor: 4000, gross_minor: 10000, share_percent: 40, status: 'pending', currency: 'USD' }], payouts: [] };
    if (path === '/creators/payouts' && opt?.body) return { id: 'po1' };
    return {};
  });
  const r = await render(wrap(<CreatorEarnings />));
  await waitFor(() => expect(r.getByText('RAHUL')).toBeTruthy());
  expect(r.getByText('You earn 40% of what fans you bring spend')).toBeTruthy();
  expect(r.getByText('Sale: vip pass')).toBeTruthy();
  await fireEvent.changeText(r.getByLabelText('Where to send it (bank or UPI details)'), 'UPI rahul@bank');
  await fireEvent.press(r.getByText('WITHDRAW 80.00 USD'));
  await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/creators/payouts', { body: { method: 'bank', destination: 'UPI rahul@bank' } }));
});
