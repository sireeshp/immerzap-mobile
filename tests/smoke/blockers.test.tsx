/** Protected video, drop list, address proof, fairness recompute, channels, activity, store buying and drawing on a party's video. */
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/api/queryClient';
import type { ImmersiveEvent } from '@/player/PlayerImmersive';
import { watch } from '@/watch/watchApi';
import AddressScreen from '../../app/account/address';
import PrivacyScreen from '../../app/account/privacy';
import BillingScreen from '../../app/account/plans';
import FairScreen from '../../app/casino/fair';
import DetailScreen from '../../app/detail/[moduleId]/[contentId]';
import PassesScreen from '../../app/passes';
import ProfileScreen from '../../app/people/[id]';
import CouponsScreen from '../../app/shop/coupons';
import CommunityScreen from '../../app/social/community/[id]';
import PartyScreen from '../../app/watch/[code]';
import { api, enable, newUser } from '../e2e/helpers';
import { route, router } from '../routerMock';

jest.mock('expo-router', () => require('../routerMock'));
jest.mock('expo-crypto', () => ({
  ...jest.requireActual('expo-crypto'),
  randomUUID: () => require('crypto').randomUUID(),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_a: string, text: string) => require('crypto').createHash('sha256').update(text).digest('hex'),
}));
const mockUploads: string[] = [];
jest.mock('expo/fetch', () => ({ fetch: async (url: string) => { mockUploads.push(url); return { ok: true, status: 201 }; } }));
jest.mock('expo-file-system', () => ({ ...jest.requireActual('expo-file-system'), File: class { uri: string; constructor(at: string) { this.uri = at; } } }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: async () => ({ granted: true }),
  launchCameraAsync: async () => ({ canceled: false, assets: [{ uri: 'file:///bill.jpg' }] }),
  launchImageLibraryAsync: async () => ({ canceled: true }),
}));
const mockBought: string[] = [];
let mockStore: { productType: string; productId: string; sku: string; name: string; price: string }[] = [];
jest.mock('@/purchases/store', () => ({
  loadStoreItems: async (...types: string[]) => mockStore.filter(i => types.includes(i.productType)),
  buyProduct: async (sku: string) => { mockBought.push(sku); },
  recoverPurchases: async () => 0,
  loadStorePlans: async () => [],
  buyPlan: async () => undefined,
}));
let mockVideo: (e: ImmersiveEvent) => void;
jest.mock('@/player/PlayerFlat', () => ({ PlayerFlat: (props: any) => { mockVideo = props.onEvent; return props.overlay ?? null; } }));
jest.mock('@/player/PlayerHost', () => ({ PlayerHost: () => null }));
jest.setTimeout(60_000);

const real = global.fetch;
const posted: { path: string; body: any }[] = [];
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
let detail: (body: any) => void = () => undefined;
beforeAll(async () => {
  await enable('casino', 'passes', 'social');
  await newUser('Unblocked');
  global.fetch = (async (url: any, init?: any) => {
    const path = new URL(String(url)).pathname.replace(/^\/api(\/v\d)?/, '');
    const note = () => posted.push({ path, body: init?.body ? JSON.parse(init.body) : undefined });
    if (path.endsWith('/xr/drops')) return json({ items: [{ dropId: 'd9', title: 'Cup final drop', sponsorName: 'Acme' }] });
    if (path.endsWith('/xr/drops/d9/claim')) { note(); return json({}); }
    if (path.endsWith('/me/kyc/address/upload')) return json({ uploadUrl: 'https://store.example.com/put', uploadHeaders: { 'x-ms-blob-type': 'BlockBlob' }, documentRef: 'address/me/1' });
    if (path.endsWith('/me/kyc/address')) { note(); return new Response(null, { status: 204 }); }
    if (path.endsWith('/communities/c9')) return json({ communityId: 'c9', name: 'Fans' });
    if (path.endsWith('/communities/c9/channels')) return json({ items: [{ id: 'c9', name: 'general', main: true }, { id: 'ch2', name: 'match day', main: false }] });
    if (/\/channels\/[^/]+\/messages$/.test(path)) { note(); return json({ items: [] }); }
    if (path.endsWith('/users/u9')) return json({ userId: 'u9', displayName: 'Robin', stats: { followers: 0, following: 0 }, isSelf: false, isFollowing: false, isBlocked: false });
    if (path.endsWith('/users/u9/activity')) return json({ items: [{ type: 'post', postId: 'post9', text: 'What a match' }] });
    if (path.endsWith('/passes') && !path.endsWith('/me/passes')) return json({ items: [{ productId: 'p9', title: 'Final pass', priceMinorUnits: 500, currency: 'USD' }] });
    if (path.endsWith('/consent/me') && init?.body) note();
    if (path.endsWith('/casino/fair/verify')) note();
    const response = await real(url, init);
    if (!path.endsWith('/detail')) return response;
    const body = await response.json() as any;
    body.item.info = { ...body.item.info, primaryUrl: 'https://example.com/film.mp4', qualities: [], isLocked: false, isLive: false, isDrm: false, actionUrl: '', projection: 'flat', is360: false, is180: false };
    delete body.adSchedule;
    detail(body);
    return json(body);
  }) as typeof fetch;
});
afterAll(() => { global.fetch = real; });
afterEach(() => { queryClient.clear(); jest.clearAllMocks(); mockStore = []; route.params = {}; });

const wrap = (node: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
  </SafeAreaProvider>
);
const wait = { timeout: 15_000 };
const first = async () => {
  const home = await api<{ modules: { moduleId: string; items: { contentId: string }[] }[] }>('/containers/container_home');
  return { moduleId: home.modules[0]!.moduleId, contentId: home.modules[0]!.items[0]!.contentId };
};

it('offers no download of a protected video', async () => {
  for (const [access, offered] of [[undefined, true], [{ locked: false, protected: true }, false]] as const) {
    queryClient.clear();
    detail = body => { body.item.info.access = access; };
    route.params = await first();
    const view = await render(wrap(<DetailScreen />));
    await waitFor(() => view.getByText('WATCH NOW'), wait);
    expect(!!view.queryByText(/DOWNLOAD/i)).toBe(offered);
    await view.unmount();
  }
  detail = () => undefined;
});

it('lists open drops and claims one', async () => {
  const view = await render(wrap(<CouponsScreen />));
  await waitFor(() => view.getByText('Cup final drop'), wait);
  await fireEvent.press(view.getByText('CLAIM'));
  await waitFor(() => view.getByText('Coupon added.'), wait);
  expect(posted.map(p => p.path).some(p => p.endsWith('/xr/drops/d9/claim'))).toBe(true);
  await view.unmount();
});

it('uploads a proof of address and sends its reference', async () => {
  const view = await render(wrap(<AddressScreen />));
  await fireEvent.press(view.getByText('Bank statement'));
  await fireEvent.press(view.getByText('TAKE A PHOTO'));
  await waitFor(() => view.getByText('Photo ready.'), wait);
  await fireEvent.press(view.getByText('SEND FOR CHECKING'));
  await waitFor(() => view.getByText(/A reviewer will check it/), wait);
  expect(mockUploads).toEqual(['https://store.example.com/put']);
  expect(posted.find(p => p.path.endsWith('/me/kyc/address'))!.body).toEqual({ documentRef: 'address/me/1', document_type: 'bank_statement' });
  await view.unmount();
});

it('works a casino round out again on the real server', async () => {
  const games = await api<{ items: { name: string }[] }>('/casino/games');
  const view = await render(wrap(<FairScreen />));
  await waitFor(() => view.getByText('Work a round out again'), wait);
  await fireEvent.press(view.getByText(games.items[0]!.name));
  await fireEvent.changeText(view.getByLabelText('Revealed server seed'), 'abc');
  await fireEvent.changeText(view.getByLabelText('Your seed for that round'), 'mine');
  await fireEvent.changeText(view.getByLabelText('Round number'), '1');
  await fireEvent.press(view.getByText('WORK IT OUT'));
  // The SHA-256 of 'abc', worked out by the server.
  await waitFor(() => view.getByText('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'), wait);
  expect(posted.find(p => p.path.endsWith('/casino/fair/verify'))!.body).toMatchObject({ serverSeed: 'abc', clientSeed: 'mine', nonce: 1, params: {} });
  await view.unmount();
});

it('switches between a community’s channels', async () => {
  route.params = { id: 'c9' };
  const view = await render(wrap(<CommunityScreen />));
  await waitFor(() => view.getByText('match day'), wait);
  await fireEvent.press(view.getByText('match day'));
  await waitFor(() => expect(posted.some(p => p.path.endsWith('/channels/ch2/messages'))).toBe(true), wait);
  await view.unmount();
});

it('shows someone’s posts on their profile', async () => {
  route.params = { id: 'u9' };
  const view = await render(wrap(<ProfileScreen />));
  await waitFor(() => view.getByText('What a match'), wait);
  await fireEvent.press(view.getByText('What a match'));
  expect(router.push).toHaveBeenCalledWith('/social/post/post9');
  await view.unmount();
});

it('saves the advert consent', async () => {
  const view = await render(wrap(<PrivacyScreen />));
  await waitFor(() => view.getByText('Adverts based on what I look at'), wait);
  // The first Yes is the analytics question's; the next is this one.
  await fireEvent.press(view.getAllByText('Yes')[1]!);
  await waitFor(() => expect(posted.some(p => p.path.endsWith('/consent/me') && p.body.attentionAds === true)).toBe(true), wait);
  await view.unmount();
});

it('buys a pass, an add-on and credits through the store', async () => {
  mockStore = [
    { productType: 'pass', productId: 'p9', sku: 'store.pass', name: 'Final pass', price: '€5.49' },
    { productType: 'addon', productId: 'extra_screen', sku: 'extra_screen', name: 'Screen', price: '€3.49' },
    { productType: 'ai_credits', productId: 'ai_credits_pack_s', sku: 'ai_credits_pack_s', name: 'Credits', price: '€5.99' },
  ];
  const passes = await render(wrap(<PassesScreen />));
  await waitFor(() => passes.getByText('BUY · €5.49'), wait);
  await fireEvent.press(passes.getByText('BUY · €5.49'));
  await passes.unmount();
  const billing = await render(wrap(<BillingScreen />));
  await waitFor(() => billing.getByText('BUY · EXTRA SIMULTANEOUS SCREEN'), wait);
  await fireEvent.press(billing.getByText('BUY · EXTRA SIMULTANEOUS SCREEN'));
  await waitFor(() => billing.getByText("BUY · €5.99"), wait);
  await fireEvent.press(billing.getByText("BUY · €5.99"));
  await waitFor(() => expect(mockBought).toEqual(['store.pass', 'extra_screen', 'ai_credits_pack_s']), wait);
  await billing.unmount();
});

it('draws on a party’s video, and shows the drawing only around its moment', async () => {
  const video = await first();
  const code = await watch.create(video.contentId, video.moduleId, 'Final');
  route.params = { code };
  const view = await render(wrap(<PartyScreen />));
  await waitFor(() => view.getByText('SHARE A SCREEN'), wait);
  await waitFor(() => expect(mockVideo).toBeTruthy(), wait);
  const at = (current: number) => act(async () => mockVideo({ kind: 'progress', current, duration: 600 }));
  await at(30);
  await fireEvent.press(view.getByText('SHARE A SCREEN'));
  await fireEvent.press(view.getByText('Draw on the video'));
  const pad = () => view.getByLabelText('Draw on the video');
  await fireEvent(pad(), 'layout', { nativeEvent: { layout: { width: 200, height: 100 } } });
  await fireEvent(pad(), 'responderGrant', { nativeEvent: { locationX: 20, locationY: 20 } });
  await fireEvent(pad(), 'responderMove', { nativeEvent: { locationX: 100, locationY: 50 } });
  await fireEvent(pad(), 'responderRelease', { nativeEvent: {} });
  await fireEvent.press(view.getByText('SHARE DRAWING'));
  await waitFor(() => view.getByText(/Drawn at 0:30/), wait);
  expect(view.getByLabelText('Drawing on the video')).toBeTruthy();
  await at(100);
  await waitFor(() => expect(view.queryByLabelText('Drawing on the video')).toBeNull(), wait);
  await at(36);
  await waitFor(() => view.getByLabelText('Drawing on the video'), wait);
  await view.unmount();
});
