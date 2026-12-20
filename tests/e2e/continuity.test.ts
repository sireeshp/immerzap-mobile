/** Moving to a headset, the two sets of leaderboards, what a match offers, and voice for a game room. */
import { playSections, type Manifest, type PlaySection } from '@/play/experience';
import type { Catalog, Room } from '@/shows/api';
import { VOICE_LINE, voiceRoomIn } from '@/shows/voice';
import { api, as, enable, newUser, refused, type Account } from './helpers';

let host: Account;
beforeAll(async () => {
  await enable('game_shows', 'social', 'watch_rooms', 'fantasy');
  host = await newUser('Host');
});

const room = (gameId: string) => api<Room>('/game-shows/rooms', { body: { gameId, bots: 2, region: 'global', language: 'en', contentPackIds: [] } });

it('hands a seat to the headset once, and only to the same account', async () => {
  const mine = await room('majority_trap');
  const { code, expiresAt } = await api<{ code: string; expiresAt: string }>('/me/handoff', { body: { roomId: mine.roomId } });
  expect(code.length).toBeGreaterThan(5);
  expect(Date.parse(expiresAt)).toBeGreaterThan(Date.now());

  await newUser('Stranger');
  expect((await refused(api(`/me/handoff/${code}/claim`, { body: {} }))).status).toBe(404);
  expect((await refused(api('/me/handoff', { body: { roomId: mine.roomId } }))).status).toBe(404);

  await as(host);
  await expect(api<{ state: { roomId: string } }>(`/me/handoff/${code}/claim`, { body: {} })).resolves.toMatchObject({ state: { roomId: mine.roomId } });
  expect((await refused(api(`/me/handoff/${code}/claim`, { body: {} }))).status).toBe(410);
});

it('marks skill games as Touch Edition and ranks phones apart from headsets', async () => {
  const { items } = await api<Catalog>('/game-shows/catalog');
  const ranked = items.filter(g => g.crossPlay === 'ranked_by_input');
  expect(ranked.map(g => g.gameId).sort()).toEqual(['concert_lightstick', 'darts', 'dont_turn_around', 'penalty_shootout', 'picture_storm_360', 'scavenger_hunt_360', 'seated_bowling']);
  expect(ranked.every(g => g.touchEdition && g.controls?.touch)).toBe(true);
  for (const board of ['touch', 'vr']) {
    await expect(api(`/game-shows/leaderboard?board=${board}&gameId=darts`)).resolves.toMatchObject({ items: expect.any(Array) });
  }
  expect((await refused(api('/game-shows/leaderboard?board=touch&gameId=majority_trap'))).status).toBe(400);
});

it.each(['penalty_shootout', 'darts', 'seated_bowling'])('%s takes the shot a flick produces', async gameId => {
  const made = await room(gameId);
  const path = `/game-shows/rooms/${made.code}/action`;
  let state = await api<Room>(path, { body: { type: 'start' } });
  for (let i = 0; i < 20 && !(state.you?.yourTurn && !state.you.moved); i++) state = await api<Room>(path, { body: { type: 'advance' } });
  const { swipeShot } = require('@/shows/gesture');
  await expect(api(path, { body: { type: 'move', data: swipeShot(20, -200, 150, 320) } })).resolves.toBeTruthy();
});

it('offers match games beside a match and none beside a film', async () => {
  // Real cards, as the app would open them: a live sports channel and a video on Home.
  const first = async (container: string) => (await api<{ modules: { items: { contentId: string }[] }[] }>(`/containers/${container}`)).modules[0].items[0].contentId;
  const match = await first('container_live');
  const film = await first('container_home');
  const menu = (await api<{ sections: PlaySection[] }>('/experience/play-menu')).sections;
  const beside = async (id: string) => playSections(await api<Manifest>(`/content/${id}/experience`), menu);
  const found = await beside(match);
  expect(found?.map(s => s.sectionId)).toContain('predictions');
  expect(found?.flatMap(s => s.games.map(g => g.gameId))).toEqual(expect.arrayContaining(['cricket_over_challenge', 'gaze_predict']));
  await expect(beside(film)).resolves.toBeNull();
});

it('gives a game room a voice room the others can join', async () => {
  await as(host);
  const made = await room('majority_trap');
  const path = `/game-shows/rooms/${made.code}`;
  const voice = await api<{ id: string }>('/rooms', { body: { name: `Game ${made.code}`, is_public: false, max_participants: 50 } });
  const out = await api<Room>(`${path}/action`, { body: { type: 'chat', data: { text: `${VOICE_LINE}${voice.id}` } } });
  expect(voiceRoomIn(out.chat, out.hostId)).toBe(voice.id);

  await newUser('Guest');
  await api(`${path}/join`, { body: {} });
  await expect(api(`/rooms/${voice.id}/join`, { method: 'POST' })).resolves.toMatchObject({ id: voice.id });
});
