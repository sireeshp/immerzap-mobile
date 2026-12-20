import { roundStats } from '@/casino/bets';
import { playSections, type Manifest, type PlaySection } from '@/play/experience';
import { pathFor } from '@/shows/api';
import { aimAt, dragView, pointInView, swipeShot, waveDetector, wrapYaw } from '@/shows/gesture';
import { VOICE_LINE, voiceRoomIn } from '@/shows/voice';

describe('flicks and aiming', () => {
  it('turns a flick into direction, height and power the server accepts', () => {
    const soft = swipeShot(0, -200, 400, 300)!;
    const hard = swipeShot(60, -200, 100, 300)!;
    expect(soft.x).toBe(0);
    expect(hard.x).toBeGreaterThan(0);
    expect(hard.power).toBeGreaterThan(soft.power);
    for (const v of [soft, hard, swipeShot(-9000, -9000, 1, 300)!]) {
      expect(Math.abs(v.x)).toBeLessThanOrEqual(100);
      expect(Math.abs(v.y)).toBeLessThanOrEqual(100);
      expect(v.power).toBeGreaterThanOrEqual(1);
      expect(v.power).toBeLessThanOrEqual(100);
    }
  });

  it('can reach the whole goal with an ordinary flick', () => {
    // The server calls y from -20 to 90 on target, with at least 30 power.
    const shot = swipeShot(0, -180, 200, 300)!;
    expect(shot.y).toBeGreaterThanOrEqual(-20);
    expect(shot.y).toBeLessThanOrEqual(90);
  });

  it('ignores a tap, a sideways drag and a downward drag', () => {
    expect(swipeShot(0, -5, 100, 300)).toBeNull();
    expect(swipeShot(200, 0, 100, 300)).toBeNull();
    expect(swipeShot(0, 200, 100, 300)).toBeNull();
  });

  it('places a throw on the board', () => {
    expect(aimAt(150, 150, 300)).toEqual({ x: 0, y: 0 });
    expect(aimAt(0, 0, 300)).toEqual({ x: -100, y: 100 });
    expect(aimAt(999, 999, 300)).toEqual({ x: 100, y: -100 });
  });
});

describe('looking around', () => {
  it('keeps angles within a half circle either way', () => {
    expect(wrapYaw(190)).toBe(-170);
    expect(wrapYaw(-190)).toBe(170);
    expect(wrapYaw(180)).toBe(180);
    expect(wrapYaw(-180)).toBe(-180);
    expect(wrapYaw(720)).toBe(0);
  });

  it('follows the finger and reads the spot touched', () => {
    expect(dragView({ yaw: 0, pitch: 0 }, -300, 0, 300, 200)).toEqual({ yaw: 90, pitch: 0 });
    expect(dragView({ yaw: 0, pitch: 0 }, 0, 9999, 300, 200).pitch).toBe(30);
    expect(pointInView({ yaw: 170, pitch: 0 }, 300, 100, 300, 200)).toEqual({ yaw: -145, pitch: 0 });
  });
});

it('counts a sharp wave once, and not the phone at rest', () => {
  const waved = waveDetector();
  expect(waved({ x: 0, y: 0, z: 1 }, 0)).toBe(false);
  expect(waved({ x: 2, y: 0, z: 1 }, 50)).toBe(true);
  expect(waved({ x: 0, y: 0, z: 1 }, 100)).toBe(false);
  expect(waved({ x: 2, y: 0, z: 1 }, 600)).toBe(true);
});

it('adds up finished rounds only', () => {
  expect(roundStats([
    { status: 'settled', stakeMinorUnits: 100, returnMinorUnits: 250 },
    { status: 'settled', stakeMinorUnits: 100, returnMinorUnits: 0 },
    { status: 'open', stakeMinorUnits: 500, returnMinorUnits: 0 },
  ])).toEqual({ rounds: 2, wins: 1, staked: 200, returned: 250, net: 50 });
});

it('takes a voice room only from the game’s host', () => {
  const chat = [
    { userId: 'host', text: `${VOICE_LINE}room_1` },
    { userId: 'other', text: `${VOICE_LINE}room_evil` },
  ];
  expect(voiceRoomIn(chat, 'host')).toBe('room_1');
  expect(voiceRoomIn(chat.slice(1), 'host')).toBeUndefined();
  expect(voiceRoomIn([{ userId: 'host', text: `${VOICE_LINE}../account` }], 'host')).toBeUndefined();
});

describe('what can be played under a video', () => {
  const menu: PlaySection[] = ['casino', 'sports', 'predictions'].map(sectionId => ({ sectionId, title: sectionId, games: [] }));
  const manifest = (kind: string, ...modules: string[]): Manifest =>
    ({ contentId: 'c', kind, surface: 'video', modules: modules.map(moduleId => ({ moduleId, title: moduleId, zone: 'social' })) });

  it('offers match games under a match, and never the casino', () => {
    expect(playSections(manifest('sports_match'), menu)?.map(s => s.sectionId)).toEqual(['predictions', 'sports']);
  });
  it('offers nothing under a film', () => {
    expect(playSections(manifest('movie', 'video'), menu)).toBeNull();
    expect(playSections(undefined, menu)).toBeNull();
  });
  it('offers everything on a game’s own content', () => {
    expect(playSections(manifest('game', 'game'), menu)).toHaveLength(3);
  });
});

it('sends games with their own screens there', () => {
  expect(pathFor('roulette', '/casino/games')).toBe('/casino/roulette');
  expect(pathFor('sports_betting', '/betting/matches')).toBe('/betting');
  expect(pathFor('fantasy_xi', '/fantasy/matches')).toBe('/fantasy');
});
