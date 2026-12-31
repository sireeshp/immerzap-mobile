/** The right of every header: search, language, what you have, and a menu for the account and the rest. */
import { MaterialIcons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useChannel } from '@/api/realtime';
import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/api/http';
import { openNavItem, useNavigation, type NavItem } from '@/api/navigation';
import { go } from '@/components/ui';
import { useMenu } from '@/web/useMenu';
import { APP_ONLY } from '@/account/appOnly';
import { useGate, featureForPath } from '@/api/gate';
import { tr } from '@/i18n/tr';
import { useLanguage } from '@/i18n/language';
import { compact } from '@/play/cash';
import { usePredictSummary } from '@/play/betMode';
import { iconFor } from '@/theme/icons';
import { useSession } from '@/state/session';
import { useMyLeague } from '@/league/League';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';

/** "EN", "HI": the language in use. */
function useCode(): string {
  const chosen = useLanguage();
  try {
    return (chosen ?? Intl.DateTimeFormat().resolvedOptions().locale).split('-')[0]!.toUpperCase();
  } catch { return 'EN'; }
}

/** "2.4K pts • 250 cr" once signed in; each half only when the server has it. */
function useBadge(): string {
  const { signedIn } = useSession();
  const points = usePredictSummary(signedIn).data?.totalPoints;
  const credits = useQuery({ queryKey: ['wallet'], enabled: signedIn, retry: false, staleTime: 60_000, queryFn: () => api<{ ai_credits?: number }>('/wallet') }).data?.ai_credits;
  return [points != null ? `${compact(points)} ${tr('pts')}` : '', credits != null ? `${compact(credits)} ${tr('cr')}` : ''].filter(Boolean).join(' • ');
}

/** How many notifications are unread (0 when signed out or the server cannot say). A new one arrives over the socket. */
function useUnread(): number {
  const { signedIn, user } = useSession();
  const client = useQueryClient();
  useChannel(signedIn && user ? `notifications:${user.userId}` : undefined, () => { client.invalidateQueries({ queryKey: ['unread-count'] }); });
  const q = useQuery({
    queryKey: ['unread-count', user?.userId], enabled: signedIn, retry: false, staleTime: 30_000, refetchInterval: 90_000,
    queryFn: () => api<{ unreadCount?: number }>('/me/notifications?limit=1'),
  });
  return q.data?.unreadCount ?? 0;
}

/** What the More menu lists. Signed out has fewer. */
export function useMoreLinks(): { label: string; path: string; icon: keyof typeof MaterialIcons.glyphMap }[] {
  const { signedIn } = useSession();
  return signedIn ? [
    { label: tr('Account'), path: '/account', icon: 'account-circle' },
    { label: tr('My picks'), path: '/betting/bets', icon: 'receipt-long' },
    { label: tr('Points and wallet'), path: '/points', icon: 'account-balance-wallet' },
    { label: tr('Invite friends'), path: '/invite', icon: 'person-add' },
    { label: tr('Plans'), path: '/account/plans', icon: 'workspace-premium' },
  ] : [
    { label: tr('Sign in'), path: '/sign-in', icon: 'login' },
    { label: tr('Plans'), path: '/account/plans', icon: 'workspace-premium' },
  ];
}

/** The shortcuts that used to head the account page: Predict, Play, picks, points, friends, messages, wallet. */
function useQuickAccess(): { id: string; label: string; icon: keyof typeof MaterialIcons.glyphMap; route: string; detail?: string }[] {
  const { signedIn } = useSession();
  const gate = useGate();
  return APP_ONLY
    .filter(e => e.top && e.path !== '/account/alerts' && (signedIn || !e.signedIn) && gate(featureForPath(e.path.split('?')[0]!)))
    .map(e => ({ id: `qa:${e.path}`, label: tr(e.title), icon: e.icon, route: e.path, detail: e.detail ? tr(e.detail) : undefined }));
}

function MoreMenu({ open, onClose, overflow, right = 0 }: { open: boolean; onClose: () => void; right?: number; overflow?: { label: string; path: string; section?: string; icon?: string }[] }) {
  const links = useMoreLinks();
  const quick = useQuickAccess();
  const tabs = useMenu();
  const tabPaths = tabs.map(m => m.path.split('?')[0]!);
  const server = useNavigation()?.menus?.more;
  const insets = useSafeAreaInsets();
  const base: { id: string; title?: string; items: NavItem[] }[] = server?.sections?.length
    ? server.sections
    : [{ id: 'more', title: undefined as string | undefined, items: links.map(l => ({ id: l.path, label: l.label, icon: l.icon, kind: 'route' as const, route: l.path })) }];
  const lead = overflow?.length ? [{ id: 'explore', title: undefined as string | undefined, items: overflow.map(o => ({ id: `ov:${o.path}`, label: o.label, icon: o.icon, kind: 'route' as const, route: o.path })) as NavItem[] }] : [];
  const merged = quick.length ? [{ id: 'quick', title: tr('Quick access'), items: quick.map(q => ({ id: q.id, label: q.label, icon: q.icon, detail: q.detail, kind: 'route' as const, route: q.route })) as NavItem[] }, ...base] : base;
  // One entry for one place: a tab already on the top bar, the same route, or the same name is listed once (the first wins).
  const alias = (r: string) => (r === '/betting/wallet' ? '/points' : r === '/betting/bets' ? '/predict/mine' : r);
  const { signedIn: isIn } = useSession();
  const league = useMyLeague().data;
  // Account comes first: your plan, what you paid and what you used.
  const account: NavItem[] = [
    { id: 'acct:me', label: tr('My account'), icon: 'person', kind: 'route' as const, route: '/account' },
    { id: 'acct:plans', label: tr('Plans'), icon: 'workspace-premium', kind: 'route' as const, route: '/account/plans' },
    { id: 'acct:creator', label: tr('Creator'), icon: 'star', kind: 'route' as const, route: '/creator' },
    ...(isIn ? [
      { id: 'acct:billing', label: tr('Billing and invoices'), icon: 'receipt-long', kind: 'route' as const, route: '/account/billing' },
      { id: 'acct:usage', label: tr('Usage'), icon: 'data-usage', kind: 'route' as const, route: '/account/usage' },
      ...(league ? [{ id: 'acct:league', label: tr('My league'), icon: 'emoji-events', kind: 'route' as const, route: '/league' }] : []),
      { id: 'acct:signout', label: tr('Sign out'), icon: 'logout', kind: 'action' as const, action: { id: 'sign_out' } },
    ] : []),
  ] as NavItem[];
  const seenRoute = new Set<string>([...tabPaths.map(alias), ...account.map(a => a.route!)]), seenName = new Set<string>([...tabs.map(m => m.label.trim().toLowerCase()), ...account.map(a => a.label.toLowerCase())]);
  // When the server sends one flat list (no menu of its own), the menu is exactly what did not fit, grouped by the server's section names.
  const flat = !server?.sections?.length && !!overflow?.length && !!overflow.some(o => o.section);
  const grouped = flat ? [...new Set(overflow!.map(o => o.section ?? ''))].map(name => ({ id: `s:${name}`, title: name || undefined, items: overflow!.filter(o => (o.section ?? '') === name).map(o => ({ id: `ov:${o.path}`, label: o.label, icon: o.icon, kind: 'route' as const, route: o.path })) as NavItem[] })) : undefined;
  const sections = (grouped ?? [...lead, ...merged])
    .map(sec => ({ ...sec, items: sec.items.filter(i => {
      const r = alias((i.route ?? '').split('?')[0]!); const n = i.label.trim().toLowerCase();
      const isLead = sec.id === 'explore' || !!grouped;
      if (!isLead && ((r && seenRoute.has(r)) || seenName.has(n))) return false;
      if (r) seenRoute.add(r); seenName.add(n);
      return true;
    }) }))
    .filter(sec => sec.items.length);
  sections.unshift({ id: 'account', title: tr('Account'), items: account });
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={tr('Close')}>
        {/* `right` lines the menu's right edge up with the Explore button instead of the screen edge. */}
        <View style={[styles.panel, { marginTop: insets.top + 56, maxHeight: '80%', alignSelf: 'flex-end', marginRight: right }]} role="menu">
          <ScrollView showsVerticalScrollIndicator={false}>
          {sections.map(sec => (
            <View key={sec.id}>
              {sec.title ? <Text style={styles.sectionTitle}>{sec.title}</Text> : null}
              {sec.items.filter(l => !/\/(account\/(alerts|language)|social\/messages)/.test(l.route ?? '')).map(l => (
                <Pressable key={l.id} accessibilityRole="menuitem" style={styles.row} onPress={() => openNavItem(l, onClose)}>
                  <MaterialIcons name={iconFor(l.icon)} size={20} color={colors.textMuted} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowText}>{l.label}</Text>
                    {l.detail ? <Text style={styles.rowDetail}>{l.detail}</Text> : null}
                  </View>
                  {l.badge ? <Text style={styles.badge}>{String(l.badge)}</Text> : null}
                </Pressable>
              ))}
            </View>
          ))}
          </ScrollView>
        </View>
      </Pressable>
    </Modal>
  );
}

/**
 * `wide` names the menu "More"; a phone shows ☰. `menu` is false where the page already has its own ☰ (the
 * narrow website), which lists these same links itself.
 */
export function HeaderActions({ wide = false, menu = true, overflow }: { wide?: boolean; menu?: boolean; overflow?: { label: string; path: string; section?: string; icon?: string }[] }) {
  const [open, setOpen] = useState(false);
  const [right, setRight] = useState(0);
  const button = useRef<{ measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null>(null);
  const { width: screenWidth } = useWindowDimensions();
  const openMenu = () => {
    // Where the button ends, so the menu drops down right under it.
    // The website's Explore button opens the Explore page, which lists everything and holds the account.
    if (wide) { go('/explore'); return; }
    if (wide && button.current?.measureInWindow) button.current.measureInWindow((x, _y, w) => { setRight(Math.max(0, screenWidth - (x + w) - 16)); setOpen(true); });
    else setOpen(true);
  };
  const code = useCode();
  const own = useBadge();
  const { signedIn } = useSession();
  const unread = useUnread();
  // The server says which buttons there are and what they say; before it answers, the built-in set.
  const actions = useNavigation()?.header?.actions;
  const by = (id: string) => actions?.find(x => x.id === id);
  const search = actions ? by('search') : { id: 'search', route: '/search' };
  const lang = actions ? by('language') : { id: 'language', label: code, route: '/account/language' };
  const balance = actions ? by('balance') : own ? { id: 'balance', label: own, route: '/points' } : undefined;
  // The Explore button is drawn here: when the server's list is longer than the bar, or it still sends its own menu action.
  const more = actions ? (by('menu') ?? (overflow?.length ? { id: 'menu', label: tr('Menu'), wideLabel: tr('Explore') } : undefined)) : { id: 'menu', label: tr('Menu'), wideLabel: tr('Explore') };
  return (
    <View style={styles.wrap}>
      {signedIn ? (
        <Pressable accessibilityRole="button" accessibilityLabel={unread ? `${tr('Notifications')}: ${unread}` : tr('Notifications')} hitSlop={8} style={styles.icon} onPress={() => go('/account/alerts')}>
          <MaterialIcons name="notifications-none" size={24} color={colors.text} />
          {unread ? <View style={styles.dot}><Text style={styles.dotText}>{unread > 99 ? '99+' : unread}</Text></View> : null}
        </Pressable>
      ) : null}
      {search ? (
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Search')} hitSlop={8} style={styles.icon} onPress={() => go(search.route ?? '/search')}>
          <MaterialIcons name="search" size={24} color={colors.text} />
        </Pressable>
      ) : null}
      {lang ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${tr('Language')}: ${lang.label ?? code}`} hitSlop={6} style={styles.pill} onPress={() => go(lang.route ?? '/account/language')}>
          <Text style={styles.pillText}>{lang.label ?? code}</Text>
        </Pressable>
      ) : null}
      {balance?.label ? (
        <Pressable accessibilityRole="button" accessibilityLabel={balance.label} hitSlop={6} style={styles.pill} onPress={() => go(balance.route ?? '/points')}>
          <Text style={styles.pillText} numberOfLines={1}>{balance.label}</Text>
        </Pressable>
      ) : null}
      {menu && more ? (
        <>
          <Pressable
            accessibilityRole="button" accessibilityLabel={wide ? tr('Explore') : tr('Menu')} accessibilityState={{ expanded: open }}
            ref={button as never} collapsable={false} style={wide ? styles.more : styles.icon} onPress={openMenu}
          >
            {wide ? <><Text style={styles.moreText}>{tr('Explore')}</Text><MaterialIcons name="expand-more" size={18} color={colors.text} /></> : <MaterialIcons name="menu" size={28} color={colors.text} />}
          </Pressable>
          <MoreMenu open={open} onClose={() => setOpen(false)} overflow={overflow} right={right} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 2, right: 0, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.live, alignItems: 'center', justifyContent: 'center' },
  dotText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  pill: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, paddingHorizontal: spacing.m, paddingVertical: spacing.xs + 2, backgroundColor: colors.surface, maxWidth: 170 },
  pillText: { ...typography.mono, color: colors.text, fontSize: sizes.xs },
  more: { flexDirection: 'row', alignItems: 'center', gap: 2, borderWidth: 1, borderColor: colors.brand, borderRadius: radius.md, paddingVertical: spacing.s, paddingLeft: spacing.l, paddingRight: spacing.m },
  moreText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', paddingHorizontal: spacing.l },
  panel: { minWidth: 230, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderHi, paddingVertical: spacing.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, paddingHorizontal: spacing.l, paddingVertical: spacing.m },
  sectionTitle: { color: colors.textDim, fontSize: sizes.xs, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1, paddingHorizontal: spacing.l, paddingTop: spacing.s },
  rowDetail: { color: colors.textMuted, fontSize: sizes.xs },
  badge: { color: colors.text, fontSize: sizes.xs, fontWeight: '800', backgroundColor: colors.brand, borderRadius: 10, paddingHorizontal: 6, overflow: 'hidden' },
  rowText: { color: colors.text, fontSize: sizes.m, fontWeight: '600' },
});
