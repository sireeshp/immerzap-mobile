import { fireEvent, render, screen } from '@testing-library/react-native';
import { SecretCircle } from '@/shows/SecretCircle';
import type { Room } from '@/shows/api';

const players = ['me', 'a', 'b', 'c', 'd', 'e'].map(id => ({ userId: id, name: id === 'me' ? 'Me' : `AI ${id}`, score: 0, bot: id !== 'me', ai: id !== 'me' }));
const base = (over: Partial<Room>): Room => ({
  roomId: 'r', code: 'ABC', gameId: 'secret_circle', status: 'playing', hostId: 'me', channel: 'c', playerCount: 6, spectatorCount: 0,
  players, chat: [], lastReveal: null, phase: 'night', alive: players.map(p => p.userId), public: { day: 1, alive: [], lastNight: '', chat: false },
  you: { score: 0, private: { role: 'infiltrator', partners: ['a'] }, moved: false, yourTurn: true }, ...over,
} as Room);
const props = { me: 'me', busy: false, host: true, send: jest.fn(), start: jest.fn(), startBusy: false, chat: jest.fn() };

test('night: pick a target and lock it', async () => {
  const send = jest.fn();
  await render(<SecretCircle {...props} send={send} room={base({})} />);
  await fireEvent.press(screen.getByText('CONTINUE TO NIGHT'));
  await fireEvent.press(screen.getByLabelText('b'));
  await fireEvent.press(screen.getByText('LOCK CHOICE: b'));
  expect(send).toHaveBeenCalledWith({ target: 'b' });
});

test('game over names the side and shows the roles', async () => {
  await render(<SecretCircle {...props} room={base({ status: 'finished', lastReveal: { step: 3, phase: 'vote', out: [], reveal: { winner: 'citizens', roles: { me: 'infiltrator', a: 'citizen' } } } })} />);
  expect(screen.getByText('The circle held.')).toBeTruthy();
  expect(screen.getByText('Losing side')).toBeTruthy();
});

test('night chat is drawn but closed, with the server reason', async () => {
  await render(<SecretCircle {...props} room={base({ talk: { chat: { open: false, reason: 'Night is silent: talk again at dawn.' }, voice: { open: false } } })} voice={<></>} />);
  await fireEvent.press(screen.getByText('CONTINUE TO NIGHT'));
  expect(screen.getAllByText('Night is silent: talk again at dawn.').length).toBeGreaterThan(0);
  expect(screen.getByLabelText('SEND MESSAGE')).toBeTruthy();
});

test('a runoff only lets the tied players be chosen and shows the ballots', async () => {
  const send = jest.fn();
  await render(<SecretCircle {...props} send={send} room={base({ phase: 'vote', public: { day: 1, runoff: true, candidates: ['a', 'b'] },
    lastReveal: { step: 2, phase: 'vote', out: [], reveal: { removed: '', tied: ['a', 'b'], runoff: true, votes: { a: 2, b: 2 }, ballots: { me: 'a', c: 'b' } } } })} />);
  expect(screen.getByText(/A tie: vote again between/)).toBeTruthy();
  expect(screen.getByText('You → a')).toBeTruthy();
  expect(screen.queryByLabelText('c')).toBeNull();
  expect(screen.getByText('PICK A PLAYER')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('a'));
  await fireEvent.press(screen.getByText('LOCK RUNOFF VOTE: a'));
  expect(send).toHaveBeenCalledWith({ target: 'a' });
});

test('infiltrators get a private team chat at night and speakers are marked', async () => {
  const teamChat = jest.fn();
  await render(<SecretCircle {...props} teamChat={teamChat} room={base({ you: { score: 0, moved: false, yourTurn: true, private: { role: 'infiltrator', partners: ['a'], teamChat: [{ userId: 'a', text: 'Pick b, quiet', at: '1' }] } } as never })} />);
  await fireEvent.press(screen.getByText('CONTINUE TO NIGHT'));
  expect(screen.getByText('Pick b, quiet')).toBeTruthy();
  expect(screen.getAllByText('Private to infiltrators').length).toBe(2);
});

test('shows how long the server has been asked to answer', async () => {
  await render(<SecretCircle {...props} busy room={base({ phase: 'vote' })} />);
  expect(screen.getByText(/Waiting for the server… 0s \/ 12s/)).toBeTruthy();
});

test('an AI player named in a message is waited for, with a count', async () => {
  const chat = jest.fn();
  await render(<SecretCircle {...props} chat={chat} room={base({ phase: 'vote', chat: [], public: { day: 1, chat: true } })} />);
  await fireEvent.changeText(screen.getByPlaceholderText('Say something to the room'), 'why a did you vote me');
  await fireEvent.press(screen.getByLabelText('SEND MESSAGE'));
  expect(chat).toHaveBeenCalled();
  expect(screen.getByText(/a is thinking… 0s/)).toBeTruthy();
});
