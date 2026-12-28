import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CreateRoom, validAi } from '@/shows/CreateRoom';

jest.mock('@/api/http', () => ({ api: jest.fn(async () => ({ items: [{ key: 'm1', name: 'Model One', free: true }] })) }));
const wrap = (ui: React.ReactElement) => <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>;

test('total players must be 4 to 20 with a seat for you', () => {
  expect(validAi(8, 3)).toBe(true);
  expect(validAi(4, 4)).toBe(false);
  expect(validAi(21, 0)).toBe(false);
});

test('set up one AI seat and open the lobby', async () => {
  const onCreate = jest.fn();
  await render(wrap(<CreateRoom title="Majority Trap" busy={false} onCreate={onCreate} />));
  await fireEvent.press(screen.getByLabelText('1'));
  await fireEvent.press(screen.getByText('SET UP AI PLAYERS'));
  await fireEvent.press(screen.getByLabelText('Bluffer'));
  await fireEvent.press(screen.getByLabelText('Sharp'));
  await fireEvent.press(screen.getByText('OPEN LOBBY'));
  expect(onCreate).toHaveBeenCalledWith({ pace: 'standard', seats: 8, ai: 1, isPublic: false, ranked: false, surprise: false, aiSeats: [{ personality: 'Bluffer', difficulty: 'sharp' }] });
});

test('public room with no AI is ranked', async () => {
  const onCreate = jest.fn();
  await render(wrap(<CreateRoom title="Majority Trap" busy={false} onCreate={onCreate} />));
  await fireEvent.press(screen.getByLabelText('0'));
  await fireEvent.press(screen.getByLabelText('PUBLIC'));
  await fireEvent.press(screen.getByText('OPEN LOBBY'));
  expect(onCreate.mock.calls[0][0]).toMatchObject({ ai: 0, isPublic: true, ranked: true });
});

test('choosing a relaxed pace is sent with the room', async () => {
  const onCreate = jest.fn();
  await render(wrap(<CreateRoom title="Majority Trap" busy={false} onCreate={onCreate} />));
  await fireEvent.press(screen.getByLabelText('Relaxed'));
  await fireEvent.press(screen.getByText('SKIP TO LOBBY'));
  expect(onCreate.mock.calls[0][0]).toMatchObject({ pace: 'relaxed' });
});
