/** Shelves drawn the way the server's `display` asks. */
import { fireEvent, render } from '@testing-library/react-native';
import { ModuleRow } from '@/components/ModuleRow';
import { gridCard, lookFor } from '@/components/shelf';
import type { ContainerModule } from '@/types/content';
import { router } from '../routerMock';

jest.mock('expo-router', () => require('../routerMock'));
const mockOpen = jest.fn(async (_url: string) => undefined);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: (url: string) => mockOpen(url) }));

const shelf = (over: Partial<ContainerModule>): ContainerModule => ({
  moduleId: 'm', moduleType: 'VideoRow', title: 'Shelf',
  items: [1, 2].map(n => ({ contentId: `c${n}`, moduleId: 'm', info: { title: `Item ${n}` } })),
  ...over,
});

it('uses the server’s look, and its own when none or an unknown one is sent', () => {
  expect(lookFor(shelf({ display: { style: 'grid', cardSize: 'large' } }))).toEqual({ style: 'grid', cardSize: 'large' });
  expect(lookFor(shelf({ moduleType: 'GameGrid' }))).toEqual({ style: 'grid', cardSize: 'small' });
  expect(lookFor(shelf({ moduleType: 'RoomGrid' }))).toEqual({ style: 'list', cardSize: 'medium' });
  expect(lookFor(shelf({ moduleType: 'AdBanner', display: { style: 'carousel' as never } }))).toEqual({ style: 'banner', cardSize: 'medium' });
});

it('fits more grid columns into a wider screen', () => {
  expect(gridCard('small', 358, 12).width).toBe(111); // three across on a phone
  expect(gridCard('medium', 358, 12).width).toBe(173);
  expect(gridCard('large', 358, 12).width).toBe(358);
  expect(gridCard('medium', 800, 12).width).toBeLessThan(200);
});

it.each(['banner', 'row', 'grid', 'list'] as const)('draws a %s shelf whose cards open', async style => {
  jest.clearAllMocks();
  const view = await render(<ModuleRow module={shelf({ display: { style, cardSize: 'small' } })} />);
  await fireEvent.press(view.getByLabelText('Item 2'));
  expect(router.push).toHaveBeenCalledWith('/detail/m/c2');
  await view.unmount();
});

it('resumes a half-watched card and opens a sponsor’s own page', async () => {
  jest.clearAllMocks();
  const view = await render(<ModuleRow module={shelf({ items: [
    { contentId: 'c1', moduleId: 'm', progressSec: 90, durationSec: 900, info: { title: 'Half' } },
    { contentId: 'ad_1', moduleId: 'home_ad', contentType: 'ad.banner', ad: { ctaUrl: 'https://example.com/x' }, info: { title: 'Sponsor' } },
  ] })} />);
  await fireEvent.press(view.getByLabelText('Half'));
  expect(router.push).toHaveBeenLastCalledWith('/detail/m/c1?resume=90');
  await fireEvent.press(view.getByLabelText('Sponsor'));
  expect(mockOpen).toHaveBeenCalledWith('https://example.com/x');
  expect(router.push).toHaveBeenCalledTimes(1);
  await view.unmount();
});
