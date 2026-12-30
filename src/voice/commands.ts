/**
 * What the assistant may do in the app: go somewhere, search, or open a game's page. It is a fixed list on purpose.
 * Buying, betting, deleting and opening rooms are not on it, whatever the model is asked to say.
 */
import { api } from '@/api/http';
import { flatCatalog, type Catalog } from '@/shows/api';

const PLACES: Record<string, string> = {
  home: '/', live: '/live', social: '/social', bet: '/predict', betting: '/predict', predict: '/predict', play: '/play', shop: '/shop',
  search: '/search', casino: '/casino', fantasy: '/fantasy', rooms: '/rooms', 'watch rooms': '/rooms', 'watch together': '/rooms',
  'game shows': '/shows', games: '/shows', 'my games': '/shows/mine', 'make a game': '/shows/create', arena: '/arena',
  account: '/account', 'my account': '/account', profile: '/people/me', wallet: '/people/wallet', 'my wallet': '/people/wallet',
  alerts: '/account/alerts', notifications: '/account/alerts', channels: '/tv', tv: '/tv', talent: '/talent', friends: '/social/friends',
  messages: '/social/feed', 'my bets': '/betting/bets', cart: '/shop/cart', orders: '/shop/orders',
};

export interface Destination { path: string; name: string }

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();

/** Game pages, by the names the server gives them. A list that cannot be read is skipped. */
async function gameNamed(name: string): Promise<Destination | undefined> {
  const [shows, casino] = await Promise.all([
    api<Catalog>('/game-shows/catalog').then(flatCatalog).catch(() => undefined),
    api<{ items: { gameId: string; name: string }[] }>('/casino/games').catch(() => undefined),
  ]);
  const show = shows?.items.find(g => g.available && g.playAt === '/game-shows/rooms' && plain(g.title) === name);
  if (show) return { path: `/shows/${encodeURIComponent(show.gameId)}`, name: show.title };
  const table = casino?.items.find(g => plain(g.name) === name);
  if (table) return { path: `/casino/${encodeURIComponent(table.gameId)}`, name: table.name };
  return undefined;
}

/** Where a command leads, or nothing when it is not one of the things the assistant may do. */
export async function destination(command: string): Promise<Destination | undefined> {
  const said = plain(command);
  const search = /^(?:search(?: for)?|find|look for) (.+)$/.exec(said);
  if (search) return { path: `/search?q=${encodeURIComponent(search[1]!)}`, name: `search for ${search[1]}` };
  const rest = said.replace(/^(?:open|go to|go|show me|show|take me to|navigate to|play) /, '').replace(/^the /, '').replace(/ (?:tab|screen|page|section)$/, '');
  // "my games" is a place of its own; "my casino" is just the casino.
  const place = [rest, rest.replace(/^my /, '')].find(name => Object.prototype.hasOwnProperty.call(PLACES, name));
  if (place) return { path: PLACES[place]!, name: place };
  return gameNamed(rest);
}
