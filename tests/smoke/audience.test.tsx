/** The "I am watching" signal, against the real API when it has the route. */
import { act, render } from '@testing-library/react-native';
import type { ImmersiveEvent } from '@/player/PlayerImmersive';
import { useAudience } from '@/watch/audience';
import { api } from '../e2e/helpers';

const real = global.fetch;
const sent: { contentId: string; stopped: boolean }[] = [];
beforeAll(() => {
  global.fetch = (async (url: any, init?: any) => {
    if (String(url).endsWith('/audience/heartbeat')) sent.push(JSON.parse(init.body));
    return real(url, init);
  }) as typeof fetch;
});
afterAll(() => { global.fetch = real; });
afterEach(() => { sent.length = 0; jest.useRealTimers(); });

let say: (e: ImmersiveEvent) => void;
function Watching({ id }: { id?: string }) {
  say = useAudience(id);
  return null;
}
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const event = async (e: ImmersiveEvent) => { await act(async () => say(e)); await flush(); };
const progress = (current: number) => event({ kind: 'progress', current, duration: 100 });

it('beats on play, every 30 seconds, and once on pause', async () => {
  jest.useFakeTimers();
  const view = await render(<Watching id="v1" />);
  await event({ kind: 'play' });
  await event({ kind: 'play' });
  expect(sent).toEqual([{ contentId: 'v1', stopped: false }]);
  await act(async () => { jest.advanceTimersByTime(60_000); });
  await flush();
  expect(sent.filter(s => !s.stopped)).toHaveLength(3);
  await event({ kind: 'pause' });
  await event({ kind: 'pause' });
  await act(async () => { jest.advanceTimersByTime(60_000); });
  expect(sent.filter(s => s.stopped)).toHaveLength(1);
  expect(sent).toHaveLength(4);
  await view.unmount();
  expect(sent).toHaveLength(4);
});

it('notices a video that started by itself, and stops on leaving', async () => {
  const view = await render(<Watching id="v2" />);
  await progress(10);
  await progress(60);
  expect(sent).toEqual([]);
  await progress(60.25);
  expect(sent).toEqual([{ contentId: 'v2', stopped: false }]);
  await view.unmount();
  await flush();
  expect(sent.at(-1)).toEqual({ contentId: 'v2', stopped: true });
});

it('says nothing during an advert', async () => {
  const view = await render(<Watching />);
  await event({ kind: 'play' });
  expect(sent).toEqual([]);
  await view.unmount();
});

it('is understood by the server', async () => {
  const home = await api<{ modules: { items: { contentId: string; contentType: string }[] }[] }>('/containers/container_home');
  // Only videos and live channels are watchable; match cards (bet_…) are after the backend deploy, and adverts and offers never.
  const watchable = home.modules.flatMap(m => m.items).find(i => /^(video|immersive|live)\./.test(i.contentType))!;
  await expect(api<{ audienceCount: number }>('/audience/heartbeat', { body: { contentId: watchable.contentId, stopped: false } }))
    .resolves.toEqual({ audienceCount: expect.any(Number) });
});
