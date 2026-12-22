const mockStore = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { setItem: async (k: string, v: string) => { mockStore.set(k, v); }, getItem: async (k: string) => mockStore.get(k) ?? null, removeItem: async (k: string) => { mockStore.delete(k); } },
}));
jest.mock('@tanstack/react-query', () => ({ useMutation: jest.fn() }));
jest.mock('react', () => ({ useEffect: jest.fn(), useState: jest.fn() }));
jest.mock('@/api/http', () => ({ api: jest.fn() }));
jest.mock('@/state/session', () => ({ useSession: jest.fn() }));

import { rememberFollowing } from '@/play/follow';

test('placing a bet is remembered as following each match once, per person', async () => {
  await rememberFollowing('u1', ['m1', 'm2']);
  expect([...mockStore.keys()].sort()).toEqual(['immerzap_follow.u1.m1', 'immerzap_follow.u1.m2']);
  expect(mockStore.get('immerzap_follow.u1.m1')).toBe('1');
  expect(mockStore.has('immerzap_follow.u2.m1')).toBe(false);
});
