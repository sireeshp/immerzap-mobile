/** What a guest sees on Home, and where the first sign-in leads. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/api/queryClient';
import { ContinueWatching } from '@/components/ContinueWatching';
import { endLocalSession } from '@/state/session';
import { saveGuestWatched } from '@/watch/local';
import SignInScreen from '../../app/sign-in';
import { as, newUser } from '../e2e/helpers';
import { router } from '../routerMock';

jest.mock('expo-router', () => require('../routerMock'));

beforeEach(async () => {
  await endLocalSession();
  await AsyncStorage.clear();
  jest.clearAllMocks();
});
afterEach(() => queryClient.clear());

const wrap = (node: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
  </SafeAreaProvider>
);
const wait = { timeout: 15_000 };

it('shows a guest what they were watching, with a hint to sign in', async () => {
  await saveGuestWatched({ contentId: 'c1', moduleId: 'm1', title: 'Final over', at: 90, duration: 900, updatedAt: new Date().toISOString() });
  const view = await render(wrap(<ContinueWatching />));
  await waitFor(() => view.getByLabelText('Resume Final over'), wait);

  await fireEvent.press(view.getByLabelText('Resume Final over'));
  expect(router.push).toHaveBeenCalledWith('/detail/m1/c1?resume=90');
  expect(view.getByText('Sign in to sync and pick up on any device.')).toBeTruthy();
  await fireEvent.press(view.getByText('NOT NOW'));
  expect(view.queryByText('Sign in to sync and pick up on any device.')).toBeNull();
  await view.unmount();
}, 40_000);

it('goes to the interests step after the first sign-in only', async () => {
  const who = await newUser('Interests');
  const first = await render(wrap(<SignInScreen />));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/welcome?step=preferences'), wait);
  await first.unmount();

  await endLocalSession();
  await as(who);
  const again = await render(wrap(<SignInScreen />));
  await waitFor(() => expect(router.back).toHaveBeenCalled(), wait);
  expect(router.replace).toHaveBeenCalledTimes(1);
  await again.unmount();
}, 40_000);
