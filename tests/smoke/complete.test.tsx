/** Adverts around a video, paid passes and add-ons, the region confirmation and the fairness check. */
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/api/queryClient';
import type { ImmersiveEvent } from '@/player/PlayerImmersive';
import LocationScreen from '../../app/account/location';
import BillingScreen from '../../app/account/plans';
import FairScreen from '../../app/casino/fair';
import DetailScreen from '../../app/detail/[moduleId]/[contentId]';
import PassesScreen from '../../app/passes';
import { api, enable, newUser } from '../e2e/helpers';
import { route } from '../routerMock';

jest.mock('expo-router', () => require('../routerMock'));
jest.mock('expo-crypto', () => ({
  ...jest.requireActual('expo-crypto'),
  randomUUID: () => require('crypto').randomUUID(),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_a: string, text: string) => require('crypto').createHash('sha256').update(text).digest('hex'),
}));
let mockEvent: (e: ImmersiveEvent) => void;
jest.mock('@/player/PlayerHost', () => ({ PlayerHost: (props: any) => { mockEvent = props.onEvent; return null; } }));
let mockCheckout = false;
jest.mock('@/api/access', () => ({ ...jest.requireActual('@/api/access'), useDigitalCheckout: () => mockCheckout }));
jest.setTimeout(60_000);

const real = global.fetch;
const sent: string[] = [];
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
const creative = (name: string) => ({ advertiserName: name, ctaUrl: 'https://example.com/a', ctaLabel: 'Visit', trackingId: `t-${name}` });
beforeAll(async () => {
  await enable('casino', 'passes');
  await newUser('Completer');
  global.fetch = (async (url: any, init?: any) => {
    const path = String(url);
    if (/\/passes$/.test(path) && !/\/me\/passes$/.test(path)) return json({ items: [{ productId: 'p1', title: 'Final pass', priceMinorUnits: 500, currency: 'USD' }] });
    if (/\/passes\/p1\/purchase$/.test(path)) { sent.push(JSON.parse(init.body).method); return json({ status: 'payment_required', checkoutUrl: 'https://pay.example.com/1' }); }
    if (/\/me\/subscription\/addons\/extra_screen/.test(path)) { sent.push('addon'); return json({ checkoutUrl: 'https://pay.example.com/2' }); }
    const response = await real(url, init);
    if (!path.includes('/detail')) return response;
    const body = await response.json() as any;
    body.item.info = { ...body.item.info, primaryUrl: 'https://example.com/film.mp4', qualities: [], isLocked: false, actionUrl: '' };
    delete body.adSchedule;
    body.pauseAd = { creative: creative('Pauser'), imageUrl: '' };
    body.bannerAd = { creative: creative('Banner'), imageUrl: '' };
    body.sponsor = { creative: creative('Acme'), provider: 'Acme' };
    body.endCard = { title: 'Up next on Immerzap', ctas: [{ label: 'Visit', ctaUrl: 'https://example.com/end' }] };
    return json(body);
  }) as typeof fetch;
});
afterAll(() => { global.fetch = real; });
afterEach(() => { queryClient.clear(); jest.clearAllMocks(); mockCheckout = false; });

const wrap = (node: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
  </SafeAreaProvider>
);
const wait = { timeout: 15_000 };
const event = (e: ImmersiveEvent) => act(async () => mockEvent(e));

it('shows the companion, the pause advert, the sponsor and the end card', async () => {
  const home = await api<{ modules: { moduleId: string; items: { contentId: string }[] }[] }>('/containers/container_home');
  route.params = { moduleId: home.modules[0]!.moduleId, contentId: home.modules[0]!.items[0]!.contentId };
  const view = await render(wrap(<DetailScreen />));
  await waitFor(() => view.getByText('WATCH NOW'), wait);
  await fireEvent.press(view.getByText('WATCH NOW'));
  expect(view.getByLabelText('Advert: Banner')).toBeTruthy();
  expect(view.getByText(/Sponsored by Acme/)).toBeTruthy();
  await event({ kind: 'pause' });
  expect(view.getByLabelText('Advert: Pauser')).toBeTruthy();
  await fireEvent.press(view.getByLabelText('Close advert'));
  expect(view.queryByLabelText('Advert: Pauser')).toBeNull();
  await event({ kind: 'ended' });
  expect(view.getByText('Up next on Immerzap')).toBeTruthy();
  await fireEvent.press(view.getByText('WATCH AGAIN'));
  expect(view.queryByText('Up next on Immerzap')).toBeNull();
  await view.unmount();
});

it('sells a pass by card only where the server allows it', async () => {
  const opened = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const closed = await render(wrap(<PassesScreen />));
  await waitFor(() => closed.getByText('Not sold in the app yet.'), wait);
  await closed.unmount();
  queryClient.clear();
  mockCheckout = true;
  const view = await render(wrap(<PassesScreen />));
  await waitFor(() => view.getByText(/^BUY BY CARD/), wait);
  await fireEvent.press(view.getByText(/^BUY BY CARD/));
  await waitFor(() => expect(opened).toHaveBeenCalledWith('https://pay.example.com/1'), wait);
  expect(sent).toContain('card');
  await view.unmount();
});

it('sells an add-on by card where the server allows it', async () => {
  const opened = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  mockCheckout = true;
  const view = await render(wrap(<BillingScreen />));
  await waitFor(() => view.getByText('BUY · EXTRA SIMULTANEOUS SCREEN'), wait);
  await fireEvent.press(view.getByText('BUY · EXTRA SIMULTANEOUS SCREEN'));
  await waitFor(() => expect(opened).toHaveBeenCalledWith('https://pay.example.com/2'), wait);
  await view.unmount();
});

it('records the region confirmation with the real server, once', async () => {
  const view = await render(wrap(<LocationScreen />));
  await waitFor(() => view.getByText(/^I confirm I'm in/), wait);
  await fireEvent.press(view.getByText(/^I confirm I'm in/));
  await waitFor(() => view.getByText(/You have confirmed/), wait);
  await view.unmount();
});

it('checks a revealed seed against the fingerprint the server showed', async () => {
  const view = await render(wrap(<FairScreen />));
  await waitFor(() => view.getByText('CHANGE SEEDS'), wait);
  await waitFor(() => view.getByText('Server seed fingerprint (SHA-256)'), wait);
  await fireEvent.press(view.getByText('CHANGE SEEDS'));
  await waitFor(() => view.getByText(/Checked: it matches/), wait);
  await fireEvent.changeText(view.getByLabelText('Revealed server seed'), 'abc');
  await fireEvent.changeText(view.getByLabelText('Fingerprint it was shown with'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  await fireEvent.press(view.getByText('CHECK'));
  await waitFor(() => view.getByText('They match.'), wait);
  await view.unmount();
});
