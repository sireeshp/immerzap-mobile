/**
 * Every room game, from lobby to results, on the real server: the room screen
 * must render at each phase, with controls whenever it is this player's turn.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/api/queryClient';
import { CHIPS_NOTICE } from '@/play/chips';
import { startingBots, type Catalog, type Room } from '@/shows/api';
import { Moves } from '@/shows/Moves';
import RoomScreen from '../../app/shows/room/[code]';
import { api, enable, newUser } from '../e2e/helpers';
import { route } from '../routerMock';

jest.mock('expo-router', () => require('../routerMock'));

const ROOM_GAMES = [
  'secret_circle', 'invisible_hand', 'majority_trap', 'shadow_chase_360', 'mind_palace', 'one_choice_tower', 'dont_turn_around',
  'territory_clash', 'picture_storm_360', 'silent_mission', 'fan_vs_star', 'nation_arena', 'crowd_controls', 'ai_mystery_case',
  'global_room_battle', 'spot_change_360', 'chain_answer', 'confidence_ladder', 'two_truths_live', 'secret_audience_mission',
  'last_light_standing', 'commentary_bingo', 'hotspot_bingo', 'live_polls', 'next_event_prediction', 'cricket_over_challenge',
  'gaze_predict', 'camera_director', 'penalty_shootout', 'darts', 'seated_bowling', 'concert_lightstick', 'scavenger_hunt_360',
  'horse_racing_lounge', 'private_texas_holdem',
];

let me = '';
beforeAll(async () => {
  await enable('game_shows', 'casino', 'games_of_chance', 'social');
  me = (await newUser('Gamer')).userId;
});

it('covers every room game the server lists', async () => {
  const { items } = await api<Catalog>('/game-shows/catalog');
  expect(items.filter(g => g.playAt === '/game-shows/rooms').map(g => g.gameId).sort()).toEqual([...ROOM_GAMES].sort());
});

const settle = async () => {
  for (let i = 0; i < 60; i++) {
    await new Promise(r => setTimeout(r, 20));
    if (!queryClient.isFetching() && i > 2) return;
  }
};
const wrap = (node: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
  </SafeAreaProvider>
);

it.each(ROOM_GAMES)('%s plays from lobby to results', async gameId => {
  const errors: string[] = [];
  const spy = jest.spyOn(console, 'error').mockImplementation((...args) => {
    const line = args.map(String).join(' ');
    if (!line.includes('not wrapped in act')) errors.push(line);
  });
  const catalog = await api<Catalog>('/game-shows/catalog');
  const game = catalog.items.find(g => g.gameId === gameId)!;
  const made = await api<Room>('/game-shows/rooms', { body: { gameId, bots: Math.max(1, startingBots(game)), region: 'global', language: 'en', contentPackIds: [] } });
  const path = `/game-shows/rooms/${made.code}`;
  route.params = { code: made.code };
  route.path = `/shows/room/${made.code}`;
  queryClient.clear();
  const screen = await render(wrap(<RoomScreen />));
  await settle();

  let room = await api<Room>(`${path}/action`, { body: { type: 'start' } });
  const seen = new Set<string>();
  for (let step = 0; step < 80 && room.status === 'playing'; step++) {
    await queryClient.refetchQueries({ queryKey: ['show-room', made.code] });
    await settle();
    expect(screen.toJSON()).not.toBeNull();
    const mine = room.you && room.you.yourTurn && !room.you.moved && (!room.alive || room.alive.includes(me));
    if (mine && !seen.has(room.phase!)) {
      seen.add(room.phase!);
      const controls = await render(wrap(<Moves room={room} me={me} busy={false} send={() => undefined} />));
      expect({ phase: room.phase, controls: controls.queryAllByRole('button').length > 0 }).toEqual({ phase: room.phase, controls: true });
      await controls.unmount();
    }
    room = await api<Room>(`${path}/action`, { body: { type: 'advance' } });
  }
  expect(room.status).toBe('finished');
  await queryClient.refetchQueries({ queryKey: ['show-room', made.code] });
  await settle();
  expect(screen.getByText('RESULTS', { exact: false })).toBeTruthy();
  // Cards are the one room game played for chips.
  expect(screen.queryByText(CHIPS_NOTICE) !== null).toBe(gameId === 'private_texas_holdem');
  expect(errors).toEqual([]);
  await screen.unmount();
  spy.mockRestore();
}, 60_000);
