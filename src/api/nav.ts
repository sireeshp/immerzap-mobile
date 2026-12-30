/** The bottom tabs are the server's `navigation.items`: their order, labels, icons, badges and containers. */
import type { NavItem } from '@/types/content';

/** Screens that already have their own address, kept so website links stay the same. */
const KNOWN: Record<string, string> = {
  container_home: '/', container_live: '/live', container_social: '/social',
  container_bet: '/predict', container_predict: '/predict', container_play: '/play', container_shop: '/shop',
};

/** Where a nav item goes, or undefined for one this app cannot open. */
export function pathForNavItem(item: NavItem): string | undefined {
  if (item.action === 'OpenSearch') return '/search';
  if (item.action && item.action !== 'LoadContainer') return undefined;
  if (!item.containerId) return undefined;
  return KNOWN[item.containerId] ?? `/c/${encodeURIComponent(item.containerId)}`;
}

/** The tabs to draw, in the server's order. Search is the magnifier in the header, not a tab. */
export const tabsOf = (items: NavItem[] | undefined) =>
  (items ?? []).flatMap(item => {
    const path = item.action === 'OpenSearch' ? undefined : pathForNavItem(item);
    return path ? [{ item, path }] : [];
  });

/** More than this many and the rest go behind a "More" tab. */
export const MAX_TABS = 4;

/** Four tabs and the rest behind More; with four or fewer there is no More. */
export function splitTabs<T>(tabs: T[], max = MAX_TABS): { main: T[]; more: T[] } {
  return tabs.length > max ? { main: tabs.slice(0, max), more: tabs.slice(max) } : { main: tabs, more: [] };
}

/** The tab a page belongs to: the longest tab address that starts it. */
export function activePath(tabs: { path: string }[], pathname: string): string | undefined {
  return tabs
    .map(t => t.path)
    .filter(p => (p === '/' ? pathname === '/' : pathname === p || pathname.startsWith(`${p}/`)))
    .sort((a, b) => b.length - a.length)[0];
}

/** Only until the server has answered for the first time: a page built ahead of time, or a first launch with no network. */
export const BEFORE_LAYOUT: NavItem[] = [
  { itemId: 'nav_home', label: 'Home', iconName: 'home', action: 'LoadContainer', containerId: 'container_home' },
  { itemId: 'nav_live', label: 'Live', iconName: 'live_tv', action: 'LoadContainer', containerId: 'container_live' },
  { itemId: 'nav_social', label: 'Social', iconName: 'group', action: 'LoadContainer', containerId: 'container_social' },
  { itemId: 'nav_bet', label: 'Predict', iconName: 'drag_indicator', action: 'LoadContainer', containerId: 'container_bet' },
  { itemId: 'nav_play', label: 'Play', iconName: 'sports_esports', action: 'LoadContainer', containerId: 'container_play' },
  { itemId: 'nav_shop', label: 'Shop', iconName: 'shopping_cart', action: 'LoadContainer', containerId: 'container_shop' },
];

/**
 * How many header links fit on the website, about 110 px each, after the logo and the
 * search and account buttons. If they all fit there is no More; if not, More takes one place.
 */
export function linksThatFit(width: number, count: number, max = 6): number {
  const room = Math.min(width, 1400) - 520;
  // At most six across the top of a wide screen; the rest sit under More.
  const fit = Math.min(max, Math.max(1, Math.floor(room / 110)));
  return count <= fit ? count : Math.max(1, fit - 1);
}
