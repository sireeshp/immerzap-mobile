/** Phone alerts: registering, and where each kind of alert opens when tapped. */
const mockPush = jest.fn();
const mockOpenUrl = jest.fn((_u: string) => Promise.resolve());
const mockApi = jest.fn((..._a: unknown[]) => Promise.resolve(undefined));
let mockLast: unknown = null;
let mockGranted = true;
let mockToken = 'ExponentPushToken[abc]';
let mockListener: ((r: unknown) => void) | undefined;
const mockChannel = jest.fn(() => Promise.resolve());

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { eas: { projectId: 'proj-1' } } } } }));
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock('@/api/http', () => ({ api: (...a: unknown[]) => (mockApi as unknown as (...x: unknown[]) => unknown)(...a) }));
jest.mock('@/state/session', () => ({ getSession: () => ({ token: 'tok', deviceId: 'dev-1' }), onSignOut: jest.fn() }));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, Linking: { openURL: (u: string) => mockOpenUrl(u) } }));
jest.mock('expo-notifications', () => ({
  // Runs as the module loads, before the test's own variables exist, so it is kept on globalThis.
  setNotificationHandler: (h: unknown) => { (globalThis as { __handler?: unknown }).__handler = h; },
  setNotificationChannelAsync: (...a: unknown[]) => (mockChannel as unknown as (...x: unknown[]) => unknown)(...a),
  getPermissionsAsync: async () => ({ granted: mockGranted }),
  requestPermissionsAsync: async () => ({ granted: true }),
  getExpoPushTokenAsync: async () => ({ data: mockToken }),
  unregisterForNotificationsAsync: () => Promise.resolve(),
  getLastNotificationResponse: () => mockLast,
  clearLastNotificationResponse: jest.fn(),
  addNotificationResponseReceivedListener: (fn: (r: unknown) => void) => { mockListener = fn; return { remove: jest.fn() }; },
  setNotificationCategoryAsync: (...a: unknown[]) => { (globalThis as { __cats?: unknown[][] }).__cats = [...((globalThis as { __cats?: unknown[][] }).__cats ?? []), a]; return Promise.resolve(); },
  getPresentedNotificationsAsync: async () => (globalThis as { __shown?: unknown[] }).__shown ?? [],
  dismissNotificationAsync: async (id: string) => { (globalThis as { __dismissed?: string[] }).__dismissed = [...((globalThis as { __dismissed?: string[] }).__dismissed ?? []), id]; },
  addNotificationReceivedListener: (fn: (n: unknown) => void) => { (globalThis as { __received?: unknown }).__received = fn; return { remove: jest.fn() }; },
  AndroidImportance: { HIGH: 4 },
}));

import { followNotice, listenForAlertTaps, openApproval, registerForAlerts } from '@/alerts/push';
import { SCREEN_PATHS } from '@/api/screenText';

const tap = (data: unknown, extra: Record<string, unknown> = {}) => ({ notification: { request: { content: { data } } }, actionIdentifier: 'expo.modules.notifications.actions.DEFAULT', ...extra });
beforeEach(() => { mockPush.mockClear(); mockOpenUrl.mockClear(); mockApi.mockClear(); mockLast = null; mockGranted = true; mockListener = undefined; });

test('an alert shows as a banner with sound while the app is open', async () => {
  const handler = (globalThis as { __handler?: unknown }).__handler as { handleNotification: (n: unknown) => Promise<Record<string, boolean>> };
  expect(await handler.handleNotification({ request: { identifier: 'n1', content: { data: {} } } })).toMatchObject({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true });
});

describe('registering this phone', () => {
  test('with permission it sends the token and device id to the server', async () => {
    expect(await registerForAlerts(false)).toBe(true);
    expect(mockApi).toHaveBeenCalledWith('/me/push-tokens', { body: { platform: 'expo', token: 'ExponentPushToken[abc]', device_id: 'dev-1' } });
  });
  test('without permission and not asking, nothing is sent', async () => {
    mockGranted = false;
    expect(await registerForAlerts(false)).toBe(false);
    expect(mockApi).not.toHaveBeenCalled();
  });
  test('without permission but asking, the prompt is shown and the token is sent', async () => {
    mockGranted = false;
    expect(await registerForAlerts(true)).toBe(true);
    expect(mockApi).toHaveBeenCalled();
  });
});

describe('tapping an alert', () => {
  const open = (data: unknown) => { const stop = listenForAlertTaps(); mockListener!(tap(data)); stop(); };

  test('a watch-party invite opens the party by its code', () => { open({ open: { action: 'JoinParty', code: 'AB12' } }); expect(mockPush).toHaveBeenCalledWith('/watch/AB12'); });
  test('a game invite opens the room', () => { open({ open: { action: 'JoinGameRoom', roomId: 'r 1', code: 'X' } }); expect(mockPush).toHaveBeenCalledWith('/shows/room/r%201'); });
  test('a game invite that carries only the room id still opens the room', () => { open({ roomId: 'room9' }); expect(mockPush).toHaveBeenCalledWith('/shows/room/room9'); });
  test('a push with only a code is a watch party', () => { open({ code: 'ZZ99' }); expect(mockPush).toHaveBeenCalledWith('/watch/ZZ99'); });
  test('an approval opens its https link in the browser, never in the app', () => {
    open({ approvalId: 'a1', url: 'https://pay.example/approve' });
    expect(mockOpenUrl).toHaveBeenCalledWith('https://pay.example/approve'); expect(mockPush).not.toHaveBeenCalled();
  });
  test('an approval with a non-https link is ignored', () => {
    expect(openApproval('http://evil.example')).toBe(false); expect(openApproval('javascript:alert(1)')).toBe(false); expect(openApproval(undefined)).toBe(false);
    expect(mockOpenUrl).not.toHaveBeenCalled();
  });
  test('an alert with nothing to open goes to the alerts list', () => { open({}); expect(mockPush).toHaveBeenCalledWith('/account/alerts'); open({ open: { action: 'None' } }); expect(mockPush).toHaveBeenLastCalledWith('/account/alerts'); });
  test('a game invite missing its room id does not go to a broken address', () => { followNotice({ action: 'JoinGameRoom' }); followNotice({ action: 'JoinParty' }); expect(mockPush).not.toHaveBeenCalled(); });
  test('an alert that launched the app is followed once', () => {
    mockLast = tap({ open: { action: 'JoinParty', code: 'L1' } });
    const stop = listenForAlertTaps(); stop();
    expect(mockPush).toHaveBeenCalledWith('/watch/L1'); expect(mockPush).toHaveBeenCalledTimes(1);
  });
});

describe('buttons on an alert', () => {
  const open = (data: unknown, extra: Record<string, unknown>) => { const stop = listenForAlertTaps(); mockListener!(tap(data, extra)); stop(); };
  test('the three kinds with buttons are registered when the phone registers', async () => {
    await registerForAlerts(false);
    const cats = ((globalThis as { __cats?: unknown[][] }).__cats ?? []).map(c => c[0]);
    expect(cats).toEqual(expect.arrayContaining(['game_invite', 'party_invite', 'dm']));
  });
  test('Join opens the room', () => { open({ roomId: 'r5' }, { actionIdentifier: 'join' }); expect(mockPush).toHaveBeenCalledWith('/shows/room/r5'); });
  test('Not now does nothing', () => { open({ roomId: 'r5' }, { actionIdentifier: 'later' }); expect(mockPush).not.toHaveBeenCalled(); });
  test('Reply sends the typed text to that thread and does not open the app', () => {
    open({ threadId: 'th 1' }, { actionIdentifier: 'reply', userText: '  on my way  ' });
    expect(mockApi).toHaveBeenCalledWith('/dms/th%201/messages', { body: { text: 'on my way' } }); expect(mockPush).not.toHaveBeenCalled();
  });
  test('an empty Reply sends nothing', () => { open({ threadId: 't' }, { actionIdentifier: 'reply', userText: '   ' }); expect(mockApi).not.toHaveBeenCalled(); });
  test('tapping a message alert opens its chat', () => { open({ threadId: 't9' }, {}); expect(mockPush).toHaveBeenCalledWith('/social/thread/t9'); });
});

describe('live moments', () => {
  const open = (data: unknown) => { const stop = listenForAlertTaps(); mockListener!(tap(data)); stop(); };
  test('a score or match-start alert opens that match', () => { open({ matchId: 'm~1' }); expect(mockPush).toHaveBeenCalledWith('/betting/m~1'); });
  test('a settled bet opens My bets, even when it also names a match', () => { open({ betId: 'b1', matchId: 'm1' }); expect(mockPush).toHaveBeenCalledWith('/betting/bets'); });
});

describe('moments from the server', () => {
  const g = globalThis as { __shown?: unknown[]; __dismissed?: string[]; __handler?: unknown; __received?: (n: unknown) => void };
  const shown = (id: string, collapseId?: string) => ({ request: { identifier: id, content: { data: { collapseId } } } });
  beforeEach(() => { g.__dismissed = []; });
  test('a new score replaces the one still showing for the same match', async () => {
    g.__shown = [shown('old', 'match:m1'), shown('other', 'match:m2'), shown('plain')];
    const h = g.__handler as { handleNotification: (n: unknown) => Promise<unknown> };
    await h.handleNotification(shown('new', 'match:m1'));
    expect(g.__dismissed).toEqual(['old']);
  });
  test('it does not dismiss itself', async () => {
    g.__shown = [shown('new', 'match:m1')];
    await (g.__handler as { handleNotification: (n: unknown) => Promise<unknown> }).handleNotification(shown('new', 'match:m1'));
    expect(g.__dismissed).toEqual([]);
  });
  test('an alert that arrives in the background also replaces the old one', async () => {
    g.__shown = [shown('old', 'game:r1'), shown('new', 'game:r1')];
    const stop = listenForAlertTaps(); g.__received!(shown('new', 'game:r1')); await new Promise(r => setTimeout(r, 0)); stop();
    expect(g.__dismissed).toEqual(['old']);
  });
  test('the Alerts list tells the app to open a match or My bets', () => {
    followNotice({ action: 'OpenMatch', matchId: 'm 1' }); expect(mockPush).toHaveBeenCalledWith('/betting/m%201');
    followNotice({ action: 'OpenBets', betId: 'b1' }); expect(mockPush).toHaveBeenLastCalledWith('/betting/bets');
    mockPush.mockClear(); followNotice({ action: 'OpenMatch' }); expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('screens the server can send', () => {
  // These are the screen ids notification_service.opens() sends today.
  const sent = ['screen_ai_studio', 'screen_talent', 'screen_people', 'screen_wallet', 'screen_subscriptions'];
  test.each(sent)('%s opens a screen in the app', id => {
    mockPush.mockClear(); followNotice({ action: 'OpenScreen', screenId: id });
    expect(Object.values(SCREEN_PATHS)).toContain(id);
    expect(mockPush).toHaveBeenCalledTimes(1);
  });
});
