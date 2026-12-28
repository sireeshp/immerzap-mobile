import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RankCard, type Rank } from '@/shows/Rank';
import { DailyScreen } from '@/shows/Daily';
import { SafetySheet } from '@/shows/Safety';
import { api } from '@/api/http';

jest.mock('@/api/http', () => ({ api: jest.fn() }));
jest.mock('@/state/session', () => ({ useSession: () => ({ signedIn: true, user: { userId: 'me' } }) }));
const wrap = (ui: React.ReactElement) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>;

const rank: Rank = { gameId: 'majority_trap', points: 140, league: 'Reader', leagueIndex: 1, matches: 12, nextLeague: 'Insider', nextAt: 250, leagues: ['Guesser', 'Reader', 'Insider'], starts: [0, 100, 250], board: [{ rank: 1, userId: 'me', name: 'Arjun', points: 300 }] };

test('rank card: league, distance to the next league, ladder', async () => {
  await render(<RankCard rank={rank} title="Majority Trap" />);
  expect(screen.getByText('READER')).toBeTruthy();
  expect(screen.getByText('110 to Insider · 12 ranked matches')).toBeTruthy();
  expect(screen.getByText('You are here')).toBeTruthy();
  expect(screen.getByText('Arjun (you)')).toBeTruthy();
});

const questions = [1, 2].map(n => ({ id: `q${n}`, text: `Question ${n}?`, answers: [{ id: 'a', text: 'Pizza' }, { id: 'b', text: 'Tacos' }] }));

test('daily: answer all crowds then submit', async () => {
  (api as jest.Mock).mockImplementation(async (path: string) => path.endsWith('/daily') ? { date: 'd', state: 'open', endsAt: new Date(Date.now() + 3600e3).toISOString(), questions } : { date: 'd', state: 'waiting', questions });
  await render(wrap(<DailyScreen />));
  for (let n = 0; n < 2; n++) {
    for (const r of ['YOUR PICK', 'FRIENDS WILL PICK', 'YOUR COUNTRY WILL PICK', 'THE WORLD WILL PICK']) await fireEvent.press(await screen.findByLabelText(`${r} Pizza`));
    if (n === 0) await fireEvent.press(screen.getByText('NEXT QUESTION'));
  }
  await fireEvent.press(screen.getByText('SUBMIT PREDICTIONS'));
  expect(api).toHaveBeenCalledWith('/game-shows/majority_trap/daily/answer', { body: { answers: [
    { questionId: 'q1', pick: 'a', friends: 'a', country: 'a', world: 'a' }, { questionId: 'q2', pick: 'a', friends: 'a', country: 'a', world: 'a' }] } });
});

test('daily results: a crowd without enough answers says so', async () => {
  (api as jest.Mock).mockResolvedValue({ date: 'd', state: 'results', questions, results: { date: 'y', read: 3, of: 5, points: 30, questions: [{ ...questions[0], mine: { pick: 'a', friends: 'a', country: 'a', world: 'b' }, crowds: { friends: { counts: { a: 52, b: 48 }, answered: 14, majority: 'a' }, country: null, world: null }, reason: 'Not enough answers yet' }] } });
  await render(wrap(<DailyScreen />));
  expect(await screen.findByText(/\+30/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Country'));
  expect(screen.getByText('Not enough answers yet')).toBeTruthy();
});

test('safety: report a person with a reason', async () => {
  (api as jest.Mock).mockReset().mockResolvedValue({ items: [] });
  const room = { roomId: 'r1', players: [{ userId: 'me', name: 'Arjun' }, { userId: 'dev', name: 'Dev' }, { userId: 'ai', name: 'Bluffer', ai: true }], isPublic: false } as never;
  await render(wrap(<SafetySheet room={room} me="me" muted={new Set()} onMute={jest.fn()} onClose={jest.fn()} />));
  await fireEvent.press(screen.getByLabelText('Report Dev'));
  await fireEvent.press(screen.getByLabelText('Cheating'));
  expect(api).toHaveBeenCalledWith('/game-shows/rooms/r1/report', { body: { userId: 'dev', reason: 'cheating' } });
});
