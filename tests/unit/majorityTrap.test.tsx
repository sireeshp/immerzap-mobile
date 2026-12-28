import { fireEvent, render, screen } from '@testing-library/react-native';
import { MajorityTrap } from '@/shows/MajorityTrap';
import type { Room } from '@/shows/api';

const players = [
  { userId: 'me', name: 'Arjun', score: 10, bot: false },
  { userId: 'maya', name: 'Maya', score: 15, bot: false },
  { userId: 'ai', name: 'Sam', score: 0, bot: true, ai: true },
  { userId: 'zara', name: 'Zara', score: 0, bot: false },
];
const answers = [{ id: 'a', text: 'Tea' }, { id: 'b', text: 'Coffee' }, { id: 'c', text: 'Juice' }];
const base = (over: Partial<Room>): Room => ({
  roomId: 'r', code: 'MT-1', gameId: 'majority_trap', status: 'playing', hostId: 'me', channel: 'c', playerCount: 4, spectatorCount: 0, players, chat: [], lastReveal: null,
  round: 2, rounds: 10, phase: 'pick', public: { question: { text: 'Best morning drink?', answers } },
  you: { score: 10, moved: false, yourTurn: true, private: { powers: { double: 1, peek: 1, shield: 1 } } },
  ...over,
} as Room);
const props = { me: 'me', busy: false, host: true, send: jest.fn(), start: jest.fn(), startBusy: false };

test('pick: choose an answer and lock it', async () => {
  const send = jest.fn();
  await render(<MajorityTrap {...props} send={send} room={base({})} />);
  await fireEvent.press(screen.getByLabelText('Coffee'));
  await fireEvent.press(screen.getByText('LOCK MY PICK'));
  expect(send).toHaveBeenCalledWith({ pick: 'b' });
});

test('guess: double power rides along with the guess', async () => {
  const send = jest.fn();
  await render(<MajorityTrap {...props} send={send} room={base({ phase: 'guess' })} />);
  await fireEvent.press(screen.getByLabelText('Tea'));
  await fireEvent.press(screen.getByLabelText('Double'));
  await fireEvent.press(screen.getByText('LOCK MY GUESS: TEA'));
  expect(send).toHaveBeenCalledWith({ guess: 'a', power: { id: 'double' } });
});

test('reveal: shows the majority and a trap line', async () => {
  const room = base({ phase: 'reveal', lastReveal: { step: 1, phase: 'reveal', out: [], reveal: { counts: { a: 3, b: 1 }, majority: ['a'], picks: { me: 'a' }, guesses: { me: 'a', maya: 'b', ai: 'b', zara: 'c' }, points: { me: 15 } } } });
  await render(<MajorityTrap {...props} room={room} />);
  expect(screen.getByText(/MAJORITY/)).toBeTruthy();
  expect(screen.getByText(/ONLY 1 OF 4 READ IT RIGHT/)).toBeTruthy();
});
