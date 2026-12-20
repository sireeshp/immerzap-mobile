/** What the server puts on a card: buttons, counts, sponsors, adverts and games. */
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { ApiError, clientHeaders } from '@/api/http';
import { ContentCard } from '@/components/ContentCard';
import { Credits } from '@/components/Credits';
import { centred } from '@/screens/ContainerScreen';
import type { ContentItem } from '@/types/content';
import { router } from '../routerMock';

jest.mock('expo-router', () => require('../routerMock'));
const mockOpen = jest.fn(async (_url: string) => undefined);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: (url: string) => mockOpen(url) }));

beforeEach(() => jest.clearAllMocks());

const live: ContentItem = {
  contentId: 'c1', moduleId: 'm', audienceCount: 1200, audienceSimulated: true,
  sponsorBadge: { label: 'Sponsored by Acme' },
  collaborations: [{ kind: 'sponsor', name: 'Acme', label: 'Paid partnership' }, { kind: 'co_host', name: 'Sam', linkUrl: 'https://example.com/sam' }],
  actions: [{ actionId: 'watch', label: 'Watch' }, { actionId: 'play_along', label: 'Play along' }],
  info: { title: 'Final', isLive: true, badgeLabel: 'LIVE' },
};

it('draws the server’s buttons, audience and paid label', async () => {
  const view = await render(<ContentCard item={live} width={200} />);
  expect(view.getByText(/watching \(demo\)/)).toBeTruthy();
  expect(view.getByText('Sponsored by Acme')).toBeTruthy();
  expect(view.getByText('Paid partnership')).toBeTruthy();
  await fireEvent.press(view.getByText('Sam'));
  expect(mockOpen).toHaveBeenCalledWith('https://example.com/sam');
  await fireEvent.press(view.getByLabelText('Watch: Final'));
  expect(router.push).toHaveBeenLastCalledWith('/detail/m/c1');
  await fireEvent.press(view.getByLabelText('Play along: Final'));
  expect(router.push).toHaveBeenLastCalledWith('/detail/m/c1?play=1');
  await view.unmount();
});

it('keeps only the main button on a small card', async () => {
  const view = await render(<ContentCard item={live} width={111} />);
  expect(view.getByLabelText('Watch: Final')).toBeTruthy();
  expect(view.queryByLabelText('Play along: Final')).toBeNull();
  await view.unmount();
});

it.each([
  ['roulette', '/casino/games', '/casino/roulette'],
  ['darts', '/game-shows/rooms', '/shows/darts'],
  ['match_odds', '/betting/matches', '/betting'],
  ['fantasy_xi', '/fantasy/matches', '/fantasy'],
  ['friends_quiz', '/challenges', '/games'],
])('opens the %s game card', async (gameId, playAt, path) => {
  const view = await render(<ContentCard item={{ contentId: `game_${gameId}`, contentType: 'game.play', moduleId: 'g', gameId, playAt, info: { title: gameId } }} />);
  await fireEvent.press(view.getByLabelText(gameId));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith(path));
  await view.unmount();
});

it('marks an advert and shows nothing where there are no credits', async () => {
  const view = await render(<ContentCard item={{ contentId: 'ad_1', contentType: 'ad.banner', moduleId: 'home_ad', ad: { ctaUrl: 'https://example.com/a' }, info: { title: 'Sponsor' } }} />);
  expect(view.getByText('Advertisement')).toBeTruthy();
  await view.unmount();
  const none = await render(<Credits list={[]} />);
  expect(none.toJSON()).toBeNull();
  await none.unmount();
});

it('puts the centre shelf in the middle, and names the device', () => {
  const ids = centred([{ moduleId: 'a', position: 'center' }, { moduleId: 'b' }, { moduleId: 'c' }]).map(m => m.moduleId);
  expect(ids).toEqual(['b', 'a', 'c']);
  expect(centred([{ moduleId: 'b' }])).toEqual([{ moduleId: 'b' }]);
  expect(clientHeaders()['X-Device-Class']).toBe('phone');
  expect(new ApiError(403, 'x', 'feature_disabled', 'switched_off').leaves).toBe(true);
});
