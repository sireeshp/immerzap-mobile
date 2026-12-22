import { nameOf, switchesOf } from '@/alerts/switches';

test('every switch the server lists is shown, known ones first and in order', () => {
  const prefs = { user_id: 'u1', marketing: false, wallet: true, scores: true, bets: true, games: true, social: true, ai_jobs: true, subscriptions: true };
  expect(switchesOf(prefs)).toEqual(['social', 'games', 'scores', 'bets', 'wallet', 'ai_jobs', 'subscriptions', 'marketing']);
});
test('a switch added on the server later still shows, with a readable name', () => {
  expect(switchesOf({ social: true, live_chat: false })).toEqual(['social', 'live_chat']);
  expect(nameOf('live_chat')).toBe('Live chat');
});
test('fields that are not switches are left out', () => { expect(switchesOf({ user_id: 'x', social: true, note: 'hi' })).toEqual(['social']); expect(switchesOf(undefined)).toEqual([]); });
test('new switches have plain names', () => { expect(nameOf('scores')).toBe('Scores and match starts'); expect(nameOf('games')).toBe('Game turns and results'); });
