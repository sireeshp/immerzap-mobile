/** The voice screens. A test server has no voice provider, so these answer for it. */
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/api/queryClient';
import CreateGameScreen from '../../app/shows/create';
import VoiceScreen from '../../app/voice';
import { api, enable, newUser } from '../e2e/helpers';
import { route, router } from '../routerMock';

jest.mock('expo-router', () => require('../routerMock'));
const mockRun = jest.fn();
let mockMessage: (e: { nativeEvent: { data: string } }) => Promise<void>;
jest.mock('react-native-webview', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    WebView: React.forwardRef((props: any, ref: any) => {
      React.useImperativeHandle(ref, () => ({ injectJavaScript: mockRun }));
      mockMessage = props.onMessage;
      return React.createElement(View, { testID: props.testID });
    }),
  };
});
jest.setTimeout(60_000);

const real = global.fetch;
let asked: any;
let offered = false;
beforeAll(async () => {
  await enable('game_shows', 'social', 'game_builder');
  await newUser('Talker');
  global.fetch = (async (url: any, init?: any) => {
    const answer = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    if (String(url).endsWith('/ai/voice/session')) {
      asked = JSON.parse(init.body);
      return answer({ url: 'wss://voice.test/s?ticket=t', bargeIn: true, maxSeconds: 60 });
    }
    const response = await real(url, init);
    if (offered && String(url).endsWith('/game-shows/builder')) {
      const body = await response.json() as any;
      return answer({ ...body, ai: { ...body.ai, voice: { available: true } } });
    }
    return response;
  }) as typeof fetch;
});
afterAll(() => { global.fetch = real; });
afterEach(() => queryClient.clear());

const wrap = (node: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
  </SafeAreaProvider>
);
const wait = { timeout: 15_000 };
const fromPage = (m: object) => act(async () => { await mockMessage({ nativeEvent: { data: JSON.stringify(m) } }); });

it('connects once the microphone is open, and opens what was asked for', async () => {
  const view = await render(wrap(<VoiceScreen />));
  await waitFor(() => view.getByTestId('voice-web'), wait);
  expect(asked).toBeUndefined();
  await fromPage({ type: 'ready' });
  expect(asked.purpose).toBe('assistant');
  expect(mockRun.mock.calls.at(-1)![0]).toContain('window.connect({"url":"wss://voice.test/s?ticket=t"');

  await fromPage({ type: 'tool_call', call_id: 'c1', name: 'app_command', arguments: { command: 'delete my account' } });
  expect(mockRun.mock.calls.at(-1)![0]).toContain('"ok":false');
  await fromPage({ type: 'tool_call', call_id: 'c2', name: 'app_command', arguments: { command: 'open shop' } });
  expect(mockRun.mock.calls.at(-1)![0]).toContain('window.toolResult("c2",{"ok":true');
  await waitFor(() => expect(router.navigate).toHaveBeenCalledWith('/shop'), wait);
  await view.unmount();
});

it('says where to allow the microphone', async () => {
  const view = await render(wrap(<VoiceScreen />));
  await waitFor(() => view.getByTestId('voice-web'), wait);
  await fromPage({ type: 'mic_denied' });
  expect(view.getByText('OPEN SETTINGS')).toBeTruthy();
  await view.unmount();
});

it('fills a game by talking, only where the server offers it, and saves only on a tap', async () => {
  route.params = {};
  const plain = await render(wrap(<CreateGameScreen />));
  await waitFor(() => plain.getByText('What kind of game?'), wait);
  await fireEvent.press(plain.getByText('Quiz'));
  expect(plain.queryByText('TALK IT THROUGH WITH AI')).toBeNull();
  await plain.unmount();
  queryClient.clear();

  offered = true;
  const view = await render(wrap(<CreateGameScreen />));
  await waitFor(() => view.getByText('What kind of game?'), wait);
  await fireEvent.press(view.getByText('Quiz'));
  await fireEvent.press(view.getByText('TALK IT THROUGH WITH AI'));
  await waitFor(() => view.getByTestId('voice-web'), wait);
  await fromPage({ type: 'ready' });
  expect(asked).toMatchObject({ purpose: 'game_builder', language: 'en', context: { templateId: 'quiz' } });
  const item = (n: number) => ({ question: `Spoken question ${n}?`, q: `Spoken question ${n}?`, options: ['Yes', 'No'], answer: 0 });
  await fromPage({ type: 'tool_call', call_id: 'c3', name: 'fill_game', arguments: { title: 'Spoken quiz', description: 'By voice', items: [1, 2, 3, 4, 5].map(item) } });
  expect(mockRun.mock.calls.at(-1)![0]).toContain('"ok":true');
  await fireEvent.press(view.getByText('END CONVERSATION'));
  expect(view.getByDisplayValue('Spoken quiz')).toBeTruthy();
  expect((await api<{ items: unknown[] }>('/game-shows/my-games')).items).toHaveLength(0);
  await view.unmount();
});
