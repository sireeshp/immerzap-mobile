/** What is reported for an advert, and interests chosen on another device. */
import { halfVisible, trackAd } from '@/analytics/ads';
import { beginSession, endSession } from '@/analytics/tracker';
import { setAnalyticsChoice } from '@/state/consent';
import { endLocalSession } from '@/state/session';
import { interestsDue } from '@/state/welcome';
import { api, newUser } from './helpers';

jest.mock('expo-router', () => require('../routerMock'));

const ad = { contentId: 'ad_1', ad: { trackingId: 'trk_1', advertiserName: 'Acme' } };

it('sends the names and fields the server bills by, only after consent', async () => {
  await endLocalSession();
  const sent = jest.spyOn(global, 'fetch');
  const events = () => sent.mock.calls.filter(c => String(c[0]).endsWith('/events/batch'))
    .flatMap(c => JSON.parse(String((c[1] as RequestInit).body)).events as { event_name: string; props: Record<string, unknown> }[]);

  await setAnalyticsChoice(false);
  await beginSession();
  trackAd(ad, 'impression');
  await endSession();
  expect(events()).toEqual([]);

  await setAnalyticsChoice(true);
  await beginSession();
  trackAd(ad, 'impression');
  trackAd(ad, 'companion_click');
  await endSession();
  const mine = events().filter(e => e.props.tracking_id === 'trk_1');
  expect(mine.map(e => [e.event_name, e.props.placement])).toEqual([['impression', 'shelf'], ['companion_click', 'shelf']]);
  sent.mockRestore();
});

it('counts a card only when half of it is on the screen', () => {
  const screen = { width: 390, height: 844 };
  expect(halfVisible(16, 100, 358, 170, screen)).toBe(true);
  expect(halfVisible(16, 700, 358, 170, screen)).toBe(false); // mostly under the tab bar
  expect(halfVisible(300, 100, 358, 170, screen)).toBe(false); // off to the side
  expect(halfVisible(0, 0, 0, 0, screen)).toBe(false);
});

it('does not ask about interests again when they were chosen elsewhere', async () => {
  const who = await newUser('Chosen');
  await api('/me/preferences', { body: { sports: ['cricket'], teams: [], creators: [], interests: [] } });
  await expect(interestsDue(who.userId)).resolves.toBe(false);
  const fresh = await newUser('Unchosen');
  await expect(interestsDue(fresh.userId)).resolves.toBe(true);
});
