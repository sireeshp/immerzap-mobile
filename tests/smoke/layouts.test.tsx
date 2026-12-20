/** The game layouts and the drawer under a match, used the way a person would, on the real API. */
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/api/queryClient';
import { PlayDrawer } from '@/play/PlayDrawer';
import { CHIPS_NOTICE } from '@/play/chips';
import type { Room } from '@/shows/api';
import CasinoGame from '../../app/casino/[gameId]';
import RoomScreen from '../../app/shows/room/[code]';
import { api, enable, newUser, update } from '../e2e/helpers';
import { route } from '../routerMock';

jest.mock('expo-router', () => require('../routerMock'));

beforeAll(async () => {
  await enable('casino', 'games_of_chance', 'game_shows', 'social', 'watch_rooms', 'match_host', 'fantasy');
  const me = await newUser('Layouts');
  await update('User', { user_id: me.userId }, { kyc_status: 'verified' });
});
afterEach(() => queryClient.clear());

const wrap = (node: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
  </SafeAreaProvider>
);
const wait = { timeout: 15_000 };

it('shows the chips notice, folds the bet sheet and switches tabs', async () => {
  route.params = { gameId: 'roulette' };
  const view = await render(wrap(<CasinoGame />));
  await waitFor(() => view.getByText('PLAY'), wait);
  expect(view.getByText(CHIPS_NOTICE)).toBeTruthy();
  expect(view.getByText('No rounds yet.')).toBeTruthy();

  await fireEvent.press(view.getByLabelText('Hide Bet controls'));
  expect(view.queryByText('ADD TO THIS SPIN')).toBeNull();
  // The main button stays under the thumb.
  expect(view.getByText('PLAY')).toBeTruthy();

  await fireEvent.press(view.getByText('Analytics'));
  expect(view.getByText('Rounds: 0 · won 0')).toBeTruthy();
  await view.unmount();
}, 40_000);

it('shows a game room’s tabs and gives a headset code', async () => {
  const room = await api<Room>('/game-shows/rooms', { body: { gameId: 'darts', bots: 1, region: 'global', language: 'en', contentPackIds: [] } });
  route.params = { code: room.code };
  const view = await render(wrap(<RoomScreen />));
  await waitFor(() => view.getByText('People'), wait);
  await waitFor(() => view.getByText(/Touch Edition/), wait);
  await fireEvent.press(view.getByText('CONTINUE IN HEADSET'));
  await waitFor(() => view.getByText(/Headset code:/), wait);
  await fireEvent.press(view.getByText('Voice'));
  // Any player joins the call named after the room; this server has no voice service to hand out.
  const sent = jest.spyOn(global, 'fetch');
  await fireEvent.press(view.getByText('JOIN VOICE'));
  await waitFor(() => view.getByText('LiveKit is not configured on this server'), wait);
  expect(sent.mock.calls.map(c => String(c[0]))).toContainEqual(expect.stringContaining(`/rooms/game_${room.roomId}/livekit-token`));
  sent.mockRestore();
  await view.unmount();
}, 40_000);

it('opens a game under a match without leaving it', async () => {
  const live = (await api<any>('/containers/container_live')).modules[0];
  const view = await render(wrap(<PlayDrawer contentId={live.items[0].contentId} />));
  await waitFor(() => view.getByLabelText('Show Play'), wait);
  await fireEvent.press(view.getByLabelText('Show Play'));
  const title = 'Cricket Over Challenge';
  await waitFor(() => view.getByText(title), wait);
  // The button waits for the catalogue before it will open a room.
  await waitFor(async () => {
    await fireEvent.press(view.getByText(title));
    view.getByText('ALL GAMES');
  }, wait);
  await waitFor(() => view.getByText('START'), wait);
  await view.unmount();
}, 60_000);
