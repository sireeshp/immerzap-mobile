/** A guest's half-watched videos stay on the phone, and join an account only when the person says so. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { endLocalSession } from '@/state/session';
import { interestsDue } from '@/state/welcome';
import { offerGuestWatched, readGuestWatched, saveGuestWatched, unaddedGuestWatched, type Watched } from '@/watch/local';
import { api, newUser } from './helpers';

interface Row { content_id: string; progress_sec: number }

// Each test signs up and waits on real requests.
jest.setTimeout(30_000);

let ids: { contentId: string; moduleId: string }[] = [];
const watched = (i: number, at: number, updatedAt = new Date().toISOString()): Watched => ({ ...ids[i]!, at, duration: 1000, updatedAt });
// Stands in for the person: notes what was asked and presses one button.
let asked: string[] = [];
const say = (button: 'Add' | 'Not mine') => jest.spyOn(Alert, 'alert').mockImplementation((title, message, buttons) => {
  asked.push(`${title} ${message}`);
  buttons?.find(b => b.text === button)?.onPress?.();
});
const settled = () => new Promise(r => setTimeout(r, 1500));
const offer = async () => { await offerGuestWatched(); await settled(); };

const mine = async () => (await api<{ items: Row[] }>('/me/continue-watching')).items;

beforeAll(async () => {
  const home = await api<any>('/containers/container_home');
  const items = (home.modules as any[]).flatMap(m => (m.items ?? []).map((i: any) => ({ contentId: i.contentId, moduleId: m.moduleId })));
  ids = [...new Map(items.filter(i => i.contentId).map(i => [i.contentId, i])).values()].slice(0, 2);
  expect(ids).toHaveLength(2);
});
beforeEach(async () => {
  await endLocalSession();
  await AsyncStorage.clear();
  asked = [];
  jest.restoreAllMocks();
});

it('keeps the latest position on the phone and forgets a finished video', async () => {
  await Promise.all([saveGuestWatched(watched(0, 100)), saveGuestWatched(watched(1, 200))]);
  await saveGuestWatched(watched(0, 300));
  expect((await readGuestWatched()).map(r => [r.contentId, r.at])).toEqual([[ids[0]!.contentId, 300], [ids[1]!.contentId, 200]]);

  await saveGuestWatched(watched(0, 960));
  expect((await readGuestWatched()).map(r => r.contentId)).toEqual([ids[1]!.contentId]);
});

it('asks before adding them, naming what was watched, and adds them once', async () => {
  say('Add');
  await saveGuestWatched({ ...watched(0, 120), title: 'First' });
  await saveGuestWatched({ ...watched(1, 240), title: 'Second' });
  await offer(); // still a guest: nothing is asked and nothing leaves the phone
  expect(asked).toEqual([]);

  await newUser('Guest');
  await offer();
  expect(asked).toEqual(['Add to your account? Watched on this phone while signed out:\n• Second\n• First']);
  expect((await mine()).map(r => [r.content_id, r.progress_sec])).toEqual([[ids[1]!.contentId, 240], [ids[0]!.contentId, 120]]);
  expect(await readGuestWatched()).toEqual([]);
  await offer();
  expect(asked).toHaveLength(1);
});

it('keeps "not mine" on the phone, and asks again only about what is watched after', async () => {
  say('Not mine');
  await saveGuestWatched(watched(0, 120, '2026-01-01T00:00:00.000Z'));
  await newUser('Borrower');
  await offer();
  expect(await mine()).toEqual([]);
  expect(await readGuestWatched()).toHaveLength(1);
  await offer();
  expect(asked).toHaveLength(1);

  await endLocalSession();
  await saveGuestWatched(watched(1, 60, '2026-02-01T00:00:00.000Z'));
  expect((await unaddedGuestWatched()).map(r => r.contentId)).toEqual([ids[1]!.contentId]);
});

it('does not wind the account back when it got further elsewhere', async () => {
  say('Add');
  await saveGuestWatched(watched(0, 50, '2020-01-01T00:00:00.000Z'));
  await newUser('Ahead');
  await api('/me/playback-progress', { body: { content_id: ids[0]!.contentId, progress_sec: 700, duration_sec: 1000 } });
  await offer();
  expect((await mine()).map(r => r.progress_sec)).toEqual([700]);
  expect(await readGuestWatched()).toEqual([]);
});

it('asks about interests once for each account', async () => {
  await newUser('Once');
  expect(await interestsDue('usr_one')).toBe(true);
  expect(await interestsDue('usr_one')).toBe(false);
  expect(await interestsDue('usr_two')).toBe(true);
});
