/** Paid videos the viewer may not watch, skipping an advert, and claiming a drop by code. The server's part is answered here. */
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/api/queryClient';
import type { ImmersiveEvent } from '@/player/PlayerImmersive';
import CouponsScreen from '../../app/shop/coupons';
import DetailScreen from '../../app/detail/[moduleId]/[contentId]';
import { api, newUser } from '../e2e/helpers';
import { route, router } from '../routerMock';

jest.mock('expo-router', () => require('../routerMock'));
let mockPlayer: { uri: string; onEvent: (e: ImmersiveEvent) => void };
jest.mock('@/player/PlayerHost', () => ({ PlayerHost: (props: any) => { mockPlayer = props; return null; } }));
jest.setTimeout(60_000);

const real = global.fetch;
let change: (body: any) => void = () => undefined;
const claimed: string[] = [];
beforeAll(async () => {
  await newUser('Viewer');
  global.fetch = (async (url: any, init?: any) => {
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    const drop = /\/xr\/drops\/([^/]+)\/claim$/.exec(String(url));
    if (drop) { claimed.push(drop[1]!); return json({}); }
    const response = await real(url, init);
    if (!String(url).includes('/detail')) return response;
    const body = await response.json() as any;
    change(body);
    return json(body);
  }) as typeof fetch;
});
afterAll(() => { global.fetch = real; });
afterEach(() => { queryClient.clear(); jest.clearAllMocks(); });

const wrap = (node: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
  </SafeAreaProvider>
);
const wait = { timeout: 15_000 };

let at = 0;
/** A different video each time, so nothing cached from the last case is shown. */
async function open() {
  const home = await api<{ modules: { moduleId: string; items: { contentId: string }[] }[] }>('/containers/container_home');
  const all = home.modules.flatMap(m => m.items.map(i => ({ moduleId: m.moduleId, contentId: i.contentId })));
  route.params = all[at++]!;
  return render(wrap(<DetailScreen />));
}

it.each([
  ['sign_in', 'SIGN IN', /Sign in to watch/, '/sign-in'],
  ['plan', 'SEE PLANS', /needs the Gold plan/, '/account/plans'],
  ['pass', 'SEE PASSES', /needs an event pass/, '/passes'],
  ['unavailable', 'UNAVAILABLE', /not available right now/, undefined],
])('a video refused for %s says so and offers the way in', async (reason, label, message, path) => {
  // Some things on a shelf are not videos and come with no details of their own.
  change = body => { body.item.info = { ...body.item.info, primaryUrl: '', qualities: [], isLocked: false, access: { locked: true, reason, plan: 'gold' } }; };
  const view = await open();
  await waitFor(() => view.getByText(message), wait);
  await fireEvent.press(view.getByText(label));
  if (path) expect(router.push).toHaveBeenCalledWith(path);
  else expect(router.push).not.toHaveBeenCalled();
  await view.unmount();
});

it('lets an advert be skipped once its time has passed', async () => {
  change = body => {
    Object.assign(body.item.info, { primaryUrl: 'https://example.com/film.mp4', qualities: [], isLocked: false, actionUrl: '' });
    body.adSchedule = { enabled: true, preroll: { videoUrl: 'https://example.com/ad.mp4', skippable: true, skipAfterSec: 5 } };
  };
  const view = await open();
  await waitFor(() => view.getByText('WATCH NOW'), wait);
  await fireEvent.press(view.getByText('WATCH NOW'));
  expect(mockPlayer.uri).toBe('https://example.com/ad.mp4');
  const played = (current: number) => act(async () => mockPlayer.onEvent({ kind: 'progress', current, duration: 30 }));
  await played(2);
  expect(view.getByText(/skip in 3s/)).toBeTruthy();
  expect(view.queryByLabelText('Skip advert')).toBeNull();
  await played(5.2);
  await fireEvent.press(view.getByLabelText('Skip advert'));
  expect(mockPlayer.uri).toBe('https://example.com/film.mp4');
  expect(view.queryByLabelText('Skip advert')).toBeNull();
  await view.unmount();
});

it('claims a drop from a typed code or a pasted link', async () => {
  route.params = {};
  const view = await render(wrap(<CouponsScreen />));
  await waitFor(() => view.getByLabelText('Drop code or link'), wait);
  for (const typed of [' drop_abc ', 'https://immerzap.com/c?drop=drop_xyz&x=1']) {
    await fireEvent.changeText(view.getByLabelText('Drop code or link'), typed);
    await fireEvent.press(view.getByText('CLAIM A DROP'));
    await waitFor(() => view.getByText('Coupon added.'), wait);
  }
  expect(claimed).toEqual(['drop_abc', 'drop_xyz']);
  await view.unmount();
});
