/** Every route is opened against the real API, with real data: it must render without crashing. */
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import fs from 'fs';
import path from 'path';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/api/queryClient';
import { api, enable, newUser, put, unique } from '../e2e/helpers';

import { route } from '../routerMock';

jest.mock('expo-router', () => require('../routerMock'));

const APP = path.resolve(__dirname, '..', '..', 'app');
const routes = (dir = APP): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? routes(path.join(dir, e.name))
    : e.name.endsWith('.tsx') && !e.name.startsWith('_') && !e.name.startsWith('+') ? [path.relative(APP, path.join(dir, e.name))] : []);

// Real ids for the routes that need one.
const ids: Record<string, Record<string, string>> = {};

beforeAll(async () => {
  await enable('casino', 'betting', 'paid_games', 'nft', 'auctions', 'fantasy', 'social', 'shop', 'game_shows', 'match_host');
  const friend = await newUser('Friend');
  const nft = `nft_${unique()}`;
  await put('nft_listing', { id: nft, owner_id: friend.userId, title: 'Smoke item', status: 'listed', listing_type: 'fixed', price_minor: 500, currency: 'USD' });
  await newUser('Smoke');
  const first = async (url: string, key: string) => (await api<any>(url).catch(() => undefined))?.items?.[0]?.[key] as string | undefined;
  const set = (route: string, params: Record<string, string | undefined>) => { ids[route] = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, v ?? 'missing'])); };
  set('people/[id].tsx', { id: friend.userId });
  set('collectables/[id].tsx', { id: nft });
  set('casino/[gameId].tsx', { gameId: 'roulette' });
  set('casino/live/[table].tsx', { table: 'roulette-1' });
  set('betting/[matchId].tsx', { matchId: await first('/betting/matches', 'matchId') });
  // The list can hold a simulated match that has just ended: take the first still being played.
  let hosted = '';
  for (const { matchId } of (await api<any>('/match-host/matches')).items) {
    try {
      hosted = (await api<any>('/match-host/sessions', { body: { matchId } })).sessionId;
      break;
    } catch (e) {
      if ((e as { status?: number }).status !== 409) throw e;
    }
  }
  set('host/[id].tsx', { id: hosted });
  set('shows/[gameId].tsx', { gameId: await first('/game-shows/games', 'gameId') });
  // A live sports channel, so the detail screen is opened with its Play drawer.
  const live = (await api<any>('/containers/container_live')).modules[0];
  set('detail/[moduleId]/[contentId].tsx', { moduleId: live.moduleId, contentId: live.items[0].contentId });
}, 60_000);

const settle = async () => {
  for (let i = 0; i < 100; i++) {
    await new Promise(r => setTimeout(r, 50));
    if (!queryClient.isFetching() && i > 4) return;
  }
};

const errors: string[] = [];
const realError = console.error;
beforeEach(() => {
  errors.length = 0;
  jest.spyOn(console, 'error').mockImplementation((...args) => {
    const line = args.map(String).join(' ');
    // Updates that arrive between test steps are expected here.
    if (!line.includes('not wrapped in act')) errors.push(line);
  });
});
afterEach(() => { queryClient.clear(); console.error = realError; });

it.each(routes())('%s', async file => {
  const mockParams = ids[file] ?? Object.fromEntries([...file.matchAll(/\[(\w+)\]/g)].map(m => [m[1], 'missing']));
  route.params = mockParams;
  route.path = `/${file.replace(/\.tsx$/, '').replace(/\([^)]*\)\//g, '').replace(/(^|\/)index$/, '')}`.replace(/\[(\w+)\]/g, (_, k) => mockParams[k]);
  const Screen = require(path.join(APP, file)).default;
  const view = await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <QueryClientProvider client={queryClient}><Screen /></QueryClientProvider>
    </SafeAreaProvider>,
  );
  await settle();
  expect(errors).toEqual([]);
  expect(view.toJSON()).not.toBeNull();
  await view.unmount();
}, 30_000);
