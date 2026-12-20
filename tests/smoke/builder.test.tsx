/** Making a game, hosting it, finding it, and being invited. */
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { followNotice, listenForAlertTaps } from '@/alerts/push';
import { queryClient } from '@/api/queryClient';
import { blank, tidy, untouched, type Builder, type Field, type UserGame } from '@/shows/builder';
import CommunityScreen from '../../app/shows/community';
import CreateGameScreen from '../../app/shows/create';
import { api, enable, newUser } from '../e2e/helpers';
import { route, router } from '../routerMock';

jest.mock('expo-router', () => require('../routerMock'));
let mockTap: (r: unknown) => void;
jest.mock('expo-notifications', () => ({
  setNotificationHandler: () => undefined, getLastNotificationResponse: () => null, unregisterForNotificationsAsync: async () => undefined,
  addNotificationResponseReceivedListener: (h: (r: unknown) => void) => { mockTap = h; return { remove: () => undefined }; },
}));
jest.setTimeout(60_000);

beforeAll(async () => {
  await enable('game_shows', 'social', 'game_builder');
  await newUser('Maker');
});
afterEach(() => queryClient.clear());

const wrap = (node: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
  </SafeAreaProvider>
);
const wait = { timeout: 15_000 };

const fields: Field[] = [
  { key: 'q', type: 'text', label: 'Question' },
  { key: 'options', type: 'text_list', label: 'Answers', min: 2, max: 4 },
  { key: 'answer', type: 'option_index', label: 'Right answer' },
];

it('keeps the right answer pointed at when empty ones are dropped', () => {
  expect(blank(fields)).toEqual({ q: '', options: ['', ''], answer: undefined });
  expect(tidy({ q: 'x', options: ['', 'b', 'c'], answer: 2 }, fields)).toEqual({ q: 'x', options: ['b', 'c'], answer: 1 });
  expect(tidy({ q: 'x', options: ['', 'b'], answer: 0 }, fields).answer).toBeUndefined();
  expect(untouched(blank(fields))).toBe(true);
  expect(untouched({ q: 'x', options: ['', ''] })).toBe(false);
});

it('writes a quiz by hand, saves it and opens a room to play it', async () => {
  const form = await api<Builder>('/game-shows/builder');
  const quiz = form.templates.find(t => t.templateId === 'quiz')!;
  route.params = {};
  const view = await render(wrap(<CreateGameScreen />));
  await waitFor(() => view.getByText(quiz.title), wait);
  await fireEvent.press(view.getByText(quiz.title));

  for (let i = 1; i <= quiz.items.min; i++) {
    await fireEvent.changeText(view.getByLabelText(`Question ${i}`), `Question number ${i}?`);
    await fireEvent.changeText(view.getByLabelText(`Answers ${i}, choice 1`), `Yes ${i}`);
    await fireEvent.changeText(view.getByLabelText(`Answers ${i}, choice 2`), `No ${i}`);
    await fireEvent.press(view.getByText(`Yes ${i}`));
  }
  await fireEvent.changeText(view.getByLabelText('Name of your game'), 'Capital cities');
  await fireEvent.press(view.getByText('SAVE'));
  await waitFor(() => view.getByText('OPEN A ROOM'), wait);
  await fireEvent.press(view.getByText('OPEN A ROOM'));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/shows\/room\//)), wait);
  expect((await api<{ items: UserGame[] }>('/game-shows/my-games')).items.map(g => g.title)).toContain('Capital cities');
  await view.unmount();
});

it('lists a public room for others to join', async () => {
  const mine = await api<{ roomId: string; title?: string }>('/game-shows/rooms', { body: { gameId: 'darts', public: true, bots: 0 } });
  await newUser('Guest');
  jest.clearAllMocks();
  const view = await render(wrap(<CommunityScreen />));
  await waitFor(() => view.getAllByText(/^JOIN /), wait);
  await fireEvent.press(view.getAllByText(/^JOIN /)[0]!);
  await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/shows/room/${mine.roomId}`), wait);
  await view.unmount();
});

it('opens the game room, not a watch party, from an invite', () => {
  jest.clearAllMocks();
  const stop = listenForAlertTaps();
  mockTap({ notification: { request: { content: { data: { roomId: 'r1', code: 'ABC123' } } } } });
  expect(router.push).toHaveBeenCalledWith('/shows/room/r1');
  stop();
});

it('opens the game room from the alerts list', () => {
  jest.clearAllMocks();
  followNotice({ action: 'JoinGameRoom', roomId: 'r2', code: 'ABC123' });
  expect(router.push).toHaveBeenCalledWith('/shows/room/r2');
});
