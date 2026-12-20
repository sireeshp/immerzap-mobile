/** Play gathered into tabs, and getting into a private room. */
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/api/queryClient';
import { grouped, isPanel, Panels } from '@/components/Panels';
import type { ContainerModule } from '@/types/content';
import RoomScreen from '../../app/rooms/[id]';
import { api, enable, newUser } from '../e2e/helpers';
import { route } from '../routerMock';

jest.mock('expo-router', () => require('../routerMock'));
jest.setTimeout(40_000);

const wrap = (node: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
  </SafeAreaProvider>
);
const wait = { timeout: 15_000 };
beforeAll(async () => { await enable('social', 'watch_rooms', 'game_shows'); });
afterEach(() => queryClient.clear());

it('shows the server’s Play panels as tabs with sub-headings', async () => {
  await newUser('Panels');
  const panels = (await api<{ modules: ContainerModule[] }>('/containers/container_play')).modules.filter(isPanel);
  expect(panels.length).toBeGreaterThan(1);
  const [first, second] = panels;
  const view = await render(wrap(<Panels panels={panels} />));
  const heading = grouped(first!.items!).find(g => g.title)!.title;
  expect(view.getByText(heading)).toBeTruthy();
  await fireEvent.press(view.getByText(second!.title!));
  expect(view.queryByText(heading)).toBeNull();
  expect(view.getByText(grouped(second!.items!).find(g => g.title)!.title)).toBeTruthy();
  await view.unmount();
});

it('asks for the code of a private room and lets the right one in', async () => {
  await newUser('Owner');
  const room = await api<{ id: string; invite_code: string }>('/rooms', { body: { name: 'Quiet one', is_public: false } });
  await newUser('Visitor');
  route.params = { id: room.id };
  const view = await render(wrap(<RoomScreen />));
  await waitFor(() => view.getByLabelText('Invite code'), wait);
  await fireEvent.changeText(view.getByLabelText('Invite code'), 'WRONG1');
  await fireEvent.press(view.getByText('JOIN'));
  await waitFor(() => view.getByText('That code did not work.'), wait);
  await fireEvent.changeText(view.getByLabelText('Invite code'), room.invite_code.toLowerCase());
  await fireEvent.press(view.getByText('JOIN'));
  await waitFor(() => view.getByText('LEAVE ROOM'), wait);
  await view.unmount();
});
