import { useLayout } from '@/api/client';
import { appRoute, useNavigation } from '@/api/navigation';
import { matchOnlyRoute } from '@/api/menu';
import { BEFORE_LAYOUT, tabsOf } from '@/api/nav';

/** The website's header is the same navigation the phone's tabs are. */
export function useMenu(): { id: string; path: string; label: string; section?: string; icon?: string }[] {
  const server = useNavigation()?.tabs?.all;
  // Every hook runs on every render, before any early return.
  const items = useLayout().data?.navigation?.items;
  if (server?.length) return server.filter(t => !!t.route && t.scope !== 'match' && t.scope !== 'room' && !matchOnlyRoute(t.route)).map(t => ({ id: t.id, path: appRoute(t.route), label: t.label, section: t.section, icon: t.icon }));
  return tabsOf(items?.length ? items : BEFORE_LAYOUT).map(t => ({ id: t.item.itemId ?? t.path, path: t.path, label: t.item.label ?? '' }));
}
