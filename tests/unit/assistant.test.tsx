import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AiAssistant, openAssistant } from '@/ai/Assistant';
import { api } from '@/api/http';
import { usePathname } from 'expo-router';

jest.mock('@/api/http', () => ({ api: jest.fn(), ApiError: class extends Error { status = 0; } }));
jest.mock('@/state/session', () => ({ useSession: () => ({ signedIn: true }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: jest.fn() }));
const wrap = (ui: React.ReactElement) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>;

beforeEach(() => {
  (usePathname as jest.Mock).mockReturnValue('/');
  (api as jest.Mock).mockImplementation(async (path: string) => path === '/ai/models' ? { items: [{ key: 'luna', name: 'Luna', free: true, default: true }], default: 'luna', freeToday: 5 } : { text: 'Hello from the AI' });
});

test('the button opens a chat, the question goes to /ai/chat and the answer shows', async () => {
  await render(wrap(<AiAssistant />));
  await fireEvent(screen.getByLabelText('Ask AI'), 'accessibilityTap');
  await fireEvent.changeText(await screen.findByLabelText('Ask anything…'), 'What is a trap bonus?');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('Hello from the AI')).toBeTruthy();
  expect((api as jest.Mock).mock.calls.find(c => c[0] === '/ai/chat')[1].body).toMatchObject({ text: 'What is a trap bonus?', model: 'luna' });
});

test('on a match it asks that match', async () => {
  (usePathname as jest.Mock).mockReturnValue('/match/sp_1');
  (api as jest.Mock).mockImplementation(async () => ({ answer: 'From the scorecard' }));
  await render(wrap(<AiAssistant />));
  await fireEvent(screen.getByLabelText('Ask AI'), 'accessibilityTap');
  await fireEvent.changeText(await screen.findByLabelText('Ask anything…'), 'Who are the key players?');
  await fireEvent.press(screen.getByLabelText('Send'));
  await waitFor(() => expect(screen.getByText('From the scorecard')).toBeTruthy());
  expect((api as jest.Mock).mock.calls.at(-1)[0]).toBe('/sports/matches/sp_1/ai/chat');
});

test('hidden inside a game room', async () => {
  (usePathname as jest.Mock).mockReturnValue('/shows/room/ABC');
  await render(wrap(<AiAssistant />));
  expect(screen.queryByLabelText('Ask AI')).toBeNull();
});

test('a question handed over by another screen opens the panel and is sent', async () => {
  (usePathname as jest.Mock).mockReturnValue('/match/sp_9');
  (api as jest.Mock).mockImplementation(async () => ({ answer: 'Compared.' }));
  await render(wrap(<AiAssistant />));
  await act(async () => { openAssistant('Compare Ada and Bo'); });
  expect(await screen.findByText('Compared.')).toBeTruthy();
  expect((api as jest.Mock).mock.calls.at(-1)[1].body).toMatchObject({ question: 'Compare Ada and Bo' });
});
