/** Taking over from a headset with the code it shows. */
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/api/queryClient';
import type { Room } from '@/shows/api';
import HandoffScreen from '../../app/account/handoff';
import { api, enable, newUser } from '../e2e/helpers';
import { router } from '../routerMock';

jest.mock('expo-router', () => require('../routerMock'));

beforeAll(async () => {
  await enable('game_shows');
  await newUser('Claimer');
});
afterEach(() => queryClient.clear());

const screen = () => render(
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <QueryClientProvider client={queryClient}><HandoffScreen /></QueryClientProvider>
  </SafeAreaProvider>,
);
const code = async (body: object) => (await api<{ code: string }>('/me/handoff', { body })).code;

it.each([
  ['a video', async () => ({ contentId: 'vid_x', positionSeconds: 95.6 }), () => '/detail/_/vid_x?resume=95'],
  ['a game seat', async () => ({ roomId: (await api<Room>('/game-shows/rooms', { body: { gameId: 'darts', bots: 1, region: 'global', language: 'en', contentPackIds: [] } })).roomId }), (b: { roomId?: string }) => `/shows/room/${b.roomId}`],
])('opens %s', async (_name, make, path) => {
  jest.clearAllMocks();
  const body = await make();
  const view = await screen();
  await fireEvent.changeText(view.getByLabelText('Headset code'), await code(body));
  await fireEvent.press(view.getByText('CONTINUE HERE'));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(path(body as { roomId?: string })), { timeout: 15_000 });
  await view.unmount();
}, 40_000);
