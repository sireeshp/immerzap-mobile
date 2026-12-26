/** The advert card: takes turns, is drawn by who pays, counts each advert it shows. */
import { act, fireEvent, render } from '@testing-library/react-native';
import { AdBanner, adStyle } from '@/components/AdBanner';
import { playerSrc } from '@/match/Around';
import { kickoff, lateBy } from '@/match/time';
import type { ContentItem } from '@/types/content';

jest.mock('expo-router', () => require('../routerMock'));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(async () => undefined) }));
const mockTrack = jest.fn();
jest.mock('@/analytics/tracker', () => ({ track: (...a: unknown[]) => mockTrack(...a) }));
import * as WebBrowser from 'expo-web-browser';

const card = (): ContentItem => ({
  contentId: 'ad1', contentType: 'ad.banner', moduleId: 'home_ad', moduleType: 'AdBanner',
  ad: {
    advertiserName: 'Kestrel', trackingId: 't1', ctaUrl: 'https://x.test/a', title: 'Direct one', adType: 'direct',
    rotation: { rotateSec: 5, ads: [
      { advertiserName: 'Kestrel', title: 'Direct one', trackingId: 't1', ctaUrl: 'https://x.test/a', adType: 'direct', placementHint: { style: 'banner' } },
      { advertiserName: 'Shopco', title: 'Partner offer', trackingId: 't2', ctaUrl: 'https://api.immerzap.com/partner-perks/ad-click/9', ctaLabel: 'Shop now', sponsored: true, adType: 'partner', placementHint: { style: 'product' } },
      { advertiserName: 'Exch', title: 'Strip ad', trackingId: 't3', adType: 'exchange' },
    ] },
  },
  info: { title: 'Direct one' },
} as unknown as ContentItem);

it('picks the layout from who pays', () => {
  expect(adStyle({ adType: 'direct' })).toBe('banner');
  expect(adStyle({ adType: 'house' })).toBe('banner');
  expect(adStyle({ adType: 'partner' })).toBe('product');
  expect(adStyle({ adType: 'exchange' })).toBe('strip');
  expect(adStyle({ adType: 'direct', placementHint: { style: 'strip' } })).toBe('strip');
});

it('swaps the advert every rotateSec, labels a partner link, and opens the server link as it is', async () => {
  jest.useFakeTimers();
  const r = await render(<AdBanner item={card()} />);
  expect(r.getByText('Direct one')).toBeTruthy();
  await act(async () => { jest.advanceTimersByTime(5000); });
  expect(r.getByText('Partner offer')).toBeTruthy();
  expect(r.getByText(/Partner link/)).toBeTruthy();
  await fireEvent.press(r.getByLabelText('Partner offer'));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://api.immerzap.com/partner-perks/ad-click/9');
  // The partner link is counted by the server, so no click event goes out for it.
  expect(mockTrack).not.toHaveBeenCalledWith(expect.objectContaining({ name: 'companion_click', trackingId: 't2' }));
  await act(async () => { jest.advanceTimersByTime(5000); });
  expect(r.getByText('Strip ad')).toBeTruthy();
  jest.useRealTimers();
});

it('adds the page host for Twitch only, and shows dates in words', () => {
  const tw = { kind: 'embed', id: 's', embed: { type: 'twitch', playerUrl: 'https://player.twitch.tv/?channel=x', needsParent: true } } as never;
  const yt = { kind: 'embed', id: 's', embed: { type: 'youtube', playerUrl: 'https://www.youtube.com/embed/abc' } } as never;
  expect(playerSrc(tw, 'immerzap.com')).toBe('https://player.twitch.tv/?channel=x&parent=immerzap.com');
  expect(playerSrc(yt, 'immerzap.com')).toBe('https://www.youtube.com/embed/abc');
  expect(kickoff('2026-12-25T07:49:12Z')).toMatch(/\d/);
  expect(kickoff(undefined)).toBe('');
  expect(lateBy(1500)).toBe('25 min late');
  expect(lateBy(7800)).toBe('2 h 10 min late');
});
