import { fireEvent, render, screen } from '@testing-library/react-native';
import { InvisibleHand } from '@/shows/InvisibleHand';
import type { Room } from '@/shows/api';

const players = [
  { userId: 'me', name: 'Arjun', score: 0, bot: false },
  { userId: 'maya', name: 'Maya', score: 0, bot: false },
  { userId: 'whale', name: 'The Whale', score: 0, bot: true, ai: true, ai_profile: { difficulty: 'sharp' } },
  { userId: 'zara', name: 'Zara', score: 0, bot: false },
];
const hand = { gold: 2, tea: 1, spices: 2, silk: 1, technology: 1, energy: 0 };
const base = (over: Partial<Room>): Room => ({
  roomId: 'r', code: 'IH-1', gameId: 'invisible_hand', status: 'playing', hostId: 'me', channel: 'c', playerCount: 4, spectatorCount: 0, players, chat: [], lastReveal: null,
  round: 3, rounds: 5, phase: 'pitch', public: { prices: { gold: 4, tea: 2, spices: 3, silk: 5, technology: 3, energy: 3 }, history: { gold: [3, 3, 4] }, claims: [{ userId: 'maya', text: 'Buying Gold' }] },
  you: { score: 0, moved: false, yourTurn: true, private: { hand, favourite: 'spices', influence: 2, mission: { text: 'Trade with three players' }, powers: [{ id: 'spyglass', state: 'ready' }, { id: 'strike', state: 'locked', how: 'Earned by a correct accusation' }], valuation: { plain: 24, projected: 36, favouriteMultiplier: 3 } } },
  ...over,
} as Room);
const props = { me: 'me', busy: false, host: true, send: jest.fn(), start: jest.fn(), startBusy: false };

test('pitch: pick a claim and a good, then post it', async () => {
  const send = jest.fn();
  await render(<InvisibleHand {...props} send={send} room={base({})} />);
  await fireEvent.press(screen.getByLabelText('Silk'));
  await fireEvent.press(screen.getByLabelText('Silk will crash'));
  await fireEvent.press(screen.getByText('POST CLAIM'));
  expect(send).toHaveBeenCalledWith({ claim: { type: 'crash', good: 'silk' } });
});

test('secret offers: build and send an offer to a named player', async () => {
  const send = jest.fn();
  await render(<InvisibleHand {...props} send={send} room={base({ phase: 'offers' })} />);
  await fireEvent.press(screen.getByLabelText('Maya'));
  await fireEvent.press(screen.getByLabelText('Gold give plus'));
  await fireEvent.press(screen.getByLabelText('Tea want plus'));
  await fireEvent.press(screen.getByText('SEND OFFER'));
  expect(send).toHaveBeenCalledWith({ offers: [{ to: 'maya', give: ['gold'], want: ['tea'] }] });
});

test('respond: accept one deal and confirm', async () => {
  const send = jest.fn();
  const room = base({ phase: 'respond' });
  room.you!.private.incoming = [{ id: 'o1', from: 'maya', give: ['gold'], want: ['tea'] }, { id: 'o2', from: 'zara', give: ['silk'], want: ['tea'], conflict: true }];
  await render(<InvisibleHand {...props} send={send} room={room} />);
  await fireEvent.press(screen.getAllByText('ACCEPT')[0]);
  await fireEvent.press(screen.getByText('CONFIRM DEALS'));
  expect(send).toHaveBeenCalledWith({ accept: ['o1'] });
});

test('accuse: name an opponent and their favourite', async () => {
  const send = jest.fn();
  await render(<InvisibleHand {...props} send={send} room={base({ phase: 'accuse' })} />);
  await fireEvent.press(screen.getByLabelText('Maya'));
  await fireEvent.press(screen.getByLabelText('Gold'));
  await fireEvent.press(screen.getByText('ACCUSE Maya ON GOLD'));
  expect(send).toHaveBeenCalledWith({ accuse: { target: 'maya', good: 'gold' } });
});

test('final round: double down on an owned good', async () => {
  const send = jest.fn();
  await render(<InvisibleHand {...props} send={send} room={base({ phase: 'final', round: 5 })} />);
  await fireEvent.press(screen.getByLabelText('DOUBLE DOWN'));
  await fireEvent.press(screen.getByLabelText('Gold'));
  await fireEvent.press(screen.getByText('CONFIRM DOUBLE DOWN'));
  expect(send).toHaveBeenCalledWith({ final: { type: 'double_down', good: 'gold' } });
});

test('end reveal shows placing, standings and the bluff card', async () => {
  const room = base({ status: 'finished', lastReveal: { step: 9, phase: 'final', out: [], reveal: { standings: [{ userId: 'maya', rank: 1, score: 148 }, { userId: 'me', rank: 2, score: 141, biggestBluff: { text: 'Buying Tea. I held it all along.', round: 3, believedBy: 2 } }] } } });
  await render(<InvisibleHand {...props} room={room} />);
  expect(screen.getByText('2nd')).toBeTruthy();
  expect(screen.getByText(/Buying Tea\. I held it all along\./)).toBeTruthy();
  expect(screen.getByText('FINAL STANDINGS')).toBeTruthy();
});
