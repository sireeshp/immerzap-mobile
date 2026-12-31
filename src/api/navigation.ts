/**
 * Every menu comes from one server call, `GET /app/navigation`: the tabs, the header buttons, the More menu,
 * the account menu and the website's links. The app draws the lists and opens each item's `route`.
 * Until the server answers (or on a server that does not have it yet) `useNavigation()` is undefined and the
 * older sources (`/app/layout`) are used.
 */
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { tr } from '@/i18n/tr';
import { Alert, Linking } from 'react-native';
import { api } from '@/api/http';
import { signOut } from '@/auth/signIn';
import { router, type Href } from 'expo-router';

/** Same as `go` in the shared screen pieces, kept here so this file does not import them (that made a loop). */
const go = (path: string) => router.push(path as Href);
import { chosenLanguage } from '@/i18n/language';
import { useSession } from '@/state/session';

export interface NavAction {
  id: string;
  confirm?: { title: string; message: string; confirmLabel?: string; cancelLabel?: string; destructive?: boolean };
  call?: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; path: string; then?: string };
  done?: { title: string; message: string };
}
export interface NavItem {
  id: string; label: string; detail?: string; icon?: string; badge?: string | number | null;
  kind?: 'route' | 'url' | 'value' | 'action'; requiresAuth?: boolean;
  route?: string; url?: string; value?: string; action?: NavAction;
}
export interface NavTab { id: string; label: string; icon?: string; route: string; /** Links, values and other non-screen entries carry no route. */ kind?: string; url?: string; containerId?: string; badge?: string | number | null; highlighted?: boolean; title?: string; items?: NavItem[]; /** The group an extra item belongs to (Quick access, Explore, ...). */ section?: string; /** What the feature is: a screen of its own, a match or room module, or part of the profile. */ scope?: 'screen' | 'match' | 'room' | 'profile'; phases?: string[] }
export interface NavMenu { title?: string; sections?: { id: string; title?: string; items: NavItem[] }[] }
export interface AccountMenu extends NavMenu {
  header?: { signedIn: boolean; title?: string; subtitle?: string; icon?: string; note?: string };
  footer?: NavItem[]; buttons?: NavItem[];
}
export interface HeaderAction { id: 'search' | 'language' | 'balance' | 'menu' | string; icon?: string; label?: string; wideLabel?: string; route?: string; menu?: string }
export interface Navigation {
  version?: number; viewer?: { signedIn?: boolean; plan?: string; mode?: string; language?: string };
  tabs?: { all?: NavTab[]; main?: NavTab[]; more?: NavTab | null; phoneMax?: number; wideMax?: number };
  header?: { actions?: HeaderAction[] };
  menus?: { more?: NavMenu; account?: AccountMenu };
  web?: { links?: NavItem[]; footer?: NavItem[] };
}

/** The app's own address for a route the server names by its API address. */
export function appRoute(route: string): string {
  if (typeof route !== 'string') return '/';
  const m = route.match(/^\/sports\/matches\/([^/?]+)\/experience/);
  if (m) return `/match/${m[1]}`;
  const s = route.match(/^\/sports\/series\/([^/?]+)/);
  if (s) return `/season/${s[1]}`;
  const f = route.match(/^\/fanrooms\/([^/?]+)/);
  if (f) return `/fanroom/${f[1]}`;
  if (route.startsWith('/sports/teams/roster')) return `/team?url=${encodeURIComponent(route)}`;
  if (/^\/live\/streams\/[^/]+$/.test(route)) return '/live/now';
  if (route === '/bet') return '/predict';
  if (route === '/subscriptions') return '/account/plans';
  if (route.startsWith('/credits')) return '/billing';
  if (route.startsWith('/sports/matches?')) return `/matches?path=${encodeURIComponent(route)}`;
  return route;
}

/** Entries the app adds to the server's More menu when the server does not list them yet. */
const LOL_ITEM: NavItem = { id: 'app:lol', label: 'League of Legends', detail: 'Pro games, players and teams since 2014', icon: 'query-stats', kind: 'route', route: '/esports/lol' };
function withApp(nav?: Navigation): Navigation | undefined {
  const more = nav?.menus?.more;
  if (!nav || !more?.sections?.length) return nav;
  if (more.sections.some(s => s.items.some(i => i.route === LOL_ITEM.route))) return nav;
  const at = Math.max(0, more.sections.findIndex(s => /explore/i.test(s.title ?? s.id)));
  const item = { ...LOL_ITEM, label: tr(LOL_ITEM.label), detail: tr(LOL_ITEM.detail!) };
  const sections = more.sections.map((s, i) => (i === at ? { ...s, items: [...s.items, item] } : s));
  return { ...nav, menus: { ...nav.menus, more: { ...more, sections } } } as Navigation;
}

/** Asked again after sign-in or sign-out and after a language change: both are part of the key. */
export function useNavigation(): Navigation | undefined {
  const { signedIn, deviceId } = useSession();
  const data = useQuery({
    queryKey: ['navigation', signedIn, chosenLanguage()],
    queryFn: () => api<Navigation>('/app/navigation'),
    // A server without it answers 404: fall back, and ask again later.
    retry: false, staleTime: 5 * 60_000, enabled: !!deviceId,
  }).data;
  return useMemo(() => withApp(data), [data]);
}

/** What tapping an item does. */
export function openNavItem(item: NavItem, after?: () => void): void {
  after?.();
  if (item.kind === 'url' && item.url) { Linking.openURL(item.url).catch(() => undefined); return; }
  if (item.kind === 'action' && item.action) { runAction(item.action); return; }
  if (item.route) go(appRoute(item.route));
}

function runAction(a: NavAction) {
  if (a.id === 'sign_out') { signOut().catch(() => undefined); return; }
  const run = async () => {
    if (!a.call) return;
    const res = await api<Record<string, string>>(a.call.path, { method: a.call.method ?? 'POST' });
    if (a.call.then === 'sign_out') await signOut();
    if (a.done) {
      const when = res?.purgeAt ? new Date(res.purgeAt).toLocaleDateString() : '';
      Alert.alert(a.done.title, a.done.message.replace('{purgeAt}', when));
    }
  };
  if (!a.confirm) { run().catch(() => undefined); return; }
  Alert.alert(a.confirm.title, a.confirm.message, [
    { text: a.confirm.cancelLabel ?? 'Cancel', style: 'cancel' },
    { text: a.confirm.confirmLabel ?? 'OK', style: a.confirm.destructive ? 'destructive' : 'default', onPress: () => { run().catch(() => undefined); } },
  ]);
}
