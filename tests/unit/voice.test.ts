/** The voice page run against a pretend microphone, speaker and socket; and what the assistant may do. */
import { fromModel, type Field } from '@/shows/builder';
import { destination } from '@/voice/commands';
import { spoken } from '@/voice/VoiceChat';
import { voiceScript } from '@/voice/page';

jest.mock('@/api/http', () => ({
  api: async (path: string) => (path === '/game-shows/catalog'
    ? { items: [{ gameId: 'darts', title: 'Darts', playAt: '/game-shows/rooms', available: true }], regions: {}, languages: {} }
    : { items: [{ gameId: 'roulette', name: 'European Roulette' }] }),
}));

const chunk = (samples: number) => Buffer.alloc(samples * 2).toString('base64');

function page({ micAllowed = true } = {}) {
  const posted: any[] = [];
  const sent: any[] = [];
  const nodes: any[] = [];
  const elements: Record<string, any> = {};
  const element = () => ({ textContent: '', className: '', hidden: false, scrollTop: 0, scrollHeight: 0, children: [] as any[], appendChild(c: any) { this.children.push(c); } });
  const $ = (id: string) => (elements[id] ??= element());
  const track = { stop: jest.fn() };
  let socket: any;
  let processor: any;
  class Socket {
    readyState = 1;
    close = jest.fn();
    constructor(public url: string) { socket = this; }
    send(text: string) { sent.push(JSON.parse(text)); }
  }
  class Context {
    sampleRate = 48_000;
    currentTime = 0;
    destination = {};
    resume() {}
    close() {}
    createBuffer(_c: number, length: number, rate: number) { const data = new Float32Array(length); return { duration: length / rate, getChannelData: () => data }; }
    createBufferSource() { const node = { connect() {}, start: jest.fn(), stop: jest.fn(), onended: null as null | (() => void), buffer: null }; nodes.push(node); return node; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createScriptProcessor() { processor = { connect() {}, disconnect() {}, onaudioprocess: null }; return processor; }
  }
  const window: any = { AudioContext: Context, ReactNativeWebView: { postMessage: (t: string) => posted.push(JSON.parse(t)) } };
  const navigator = { mediaDevices: { getUserMedia: async () => { if (!micAllowed) throw new Error('NotAllowedError'); return { getTracks: () => [track] }; } } };
  new Function('window', 'document', 'navigator', 'WebSocket', 'atob', 'btoa', voiceScript)(
    window, { getElementById: $, createElement: element }, navigator, Socket, atob, btoa,
  );
  return {
    window, posted, sent, nodes, track, $,
    get socket() { return socket; },
    hear: (m: object) => socket.onmessage({ data: JSON.stringify(m) }),
    speak: () => processor.onaudioprocess({ inputBuffer: { getChannelData: () => new Float32Array(4096).fill(0.5) } }),
  };
}

async function started(session: object = {}) {
  const p = page();
  p.$('start').onclick();
  await Promise.resolve();
  await Promise.resolve();
  p.window.connect({ url: 'wss://voice.test/s?ticket=t', bargeIn: true, maxSeconds: 0, ...session });
  p.socket.onopen();
  return p;
}

it('asks for the microphone before any session, and says when it is refused', async () => {
  const p = page({ micAllowed: false });
  p.$('start').onclick();
  await new Promise(done => setTimeout(done, 0));
  expect(p.posted).toEqual([{ type: 'mic_denied' }]);
});

it('sends start, then the microphone as 24 kHz PCM16', async () => {
  const p = await started();
  expect(p.posted).toEqual([{ type: 'ready' }]);
  expect(p.sent[0]).toEqual({ type: 'start' });
  p.speak();
  const audio = Buffer.from(p.sent[1].audio, 'base64');
  // The pretend microphone hands over 4096 samples at 48 kHz: half as many at 24 kHz.
  expect(audio.length).toBe(2048 * 2);
  expect(audio.readInt16LE(0)).toBeGreaterThan(16_000);
});

it('reports what was heard of each reply, also when interrupted', async () => {
  const p = await started();
  p.hear({ type: 'assistant_audio', audio: chunk(2400) });
  p.hear({ type: 'assistant_audio', audio: chunk(2400) });
  p.nodes[0].onended();
  expect(p.sent.at(-1)).toEqual({ type: 'played', ms: 100 });
  p.hear({ type: 'clear_audio' });
  expect(p.nodes[1].stop).toHaveBeenCalled();
  expect(p.sent.at(-1)).toEqual({ type: 'played', ms: 100 });
  // The next reply counts from nothing.
  p.hear({ type: 'assistant_audio', audio: chunk(1200) });
  p.nodes[2].onended();
  expect(p.sent.at(-1)).toEqual({ type: 'played', ms: 50 });
  p.hear({ type: 'assistant_audio', audio: chunk(1200) });
  p.$('stop').onclick();
  expect(p.sent.slice(-2).map(m => m.type)).toEqual(['played', 'interrupt']);
});

it('keeps the microphone quiet while the assistant talks when barge-in is off', async () => {
  const p = await started({ bargeIn: false });
  p.hear({ type: 'state', state: 'speaking' });
  p.speak();
  expect(p.sent).toHaveLength(1);
  p.hear({ type: 'state', state: 'idle' });
  p.speak();
  expect(p.sent.at(-1).type).toBe('audio');
});

it('passes a tool call to the app and its answer back', async () => {
  const p = await started();
  p.hear({ type: 'tool_call', call_id: 'c1', name: 'app_command', arguments: { command: 'open live' } });
  expect(p.posted.at(-1)).toEqual({ type: 'tool_call', call_id: 'c1', name: 'app_command', arguments: { command: 'open live' } });
  p.window.toolResult('c1', { ok: true });
  expect(p.sent.at(-1)).toEqual({ type: 'tool_result', call_id: 'c1', output: { ok: true } });
});

it('shows the words of both sides', async () => {
  const p = await started();
  p.hear({ type: 'user_transcript', text: 'open darts', final: true });
  p.hear({ type: 'assistant_delta', text: 'Open' });
  p.hear({ type: 'assistant_delta', text: 'ing.' });
  p.hear({ type: 'assistant_message', text: 'Opening darts.', final: true });
  expect(p.$('log').children.map((c: any) => c.textContent)).toEqual(['open darts', 'Opening darts.']);
});

it('lets go of the microphone when the time is up or the server refuses', async () => {
  jest.useFakeTimers();
  const timed = await started({ maxSeconds: 60 });
  jest.advanceTimersByTime(60_000);
  expect(timed.sent.at(-1)).toEqual({ type: 'stop' });
  expect(timed.track.stop).toHaveBeenCalled();
  jest.useRealTimers();
  const refused = await started();
  refused.hear({ type: 'error', code: 'insufficient_credits', message: 'x' });
  expect(refused.$('status').textContent).toMatch(/no credits/);
  expect(refused.track.stop).toHaveBeenCalled();
});

it('goes where it is asked', async () => {
  await expect(destination('Open the Live tab.')).resolves.toMatchObject({ path: '/live' });
  await expect(destination('show me my games')).resolves.toMatchObject({ path: '/shows/mine' });
  await expect(destination('bet')).resolves.toMatchObject({ path: '/predict' });
  await expect(destination('search for cricket highlights')).resolves.toMatchObject({ path: '/search?q=cricket%20highlights' });
  await expect(destination('play darts')).resolves.toMatchObject({ path: '/shows/darts' });
  await expect(destination('open European Roulette')).resolves.toMatchObject({ path: '/casino/roulette' });
});

it('never buys, bets or deletes', async () => {
  for (const command of ['buy the gold plan', 'place a bet of 10 on India', 'delete my account', 'delete this game', 'send 50 coins to Sam', 'open a room and invite everyone']) {
    await expect(destination(command)).resolves.toBeUndefined();
  }
});

it('holds what the model wrote to the form', () => {
  const fields: Field[] = [
    { key: 'q', type: 'text', label: 'Question', maxLength: 5 },
    { key: 'options', type: 'text_list', label: 'Answers', min: 2, max: 3 },
    { key: 'answer', type: 'option_index', label: 'Right' },
  ];
  expect(fromModel({ q: 'abcdefgh', options: ['a', 'b', 'c', 'd'], answer: 'b', extra: 1 }, fields)).toEqual({ q: 'abcde', options: ['a', 'b', 'c'], answer: 1 });
  expect(fromModel({ options: ['a'], answer: 9 }, fields)).toEqual({ q: '', options: ['a', ''], answer: undefined });
  expect(fromModel('nonsense', fields)).toEqual({ q: '', options: ['', ''], answer: undefined });
});

it('asks only for a language the server speaks', () => {
  expect(spoken('hi-IN')).toBe('hi');
  expect(spoken('de-DE')).toBe('en');
});
