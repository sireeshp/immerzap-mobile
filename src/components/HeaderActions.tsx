/** The right of every header: search, language, what you have, and a menu for the account and the rest. */
import { MaterialIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/api/http';
import { openNavItem, useNavigation, type NavItem } from '@/api/navigation';
import { go } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { useLanguage } from '@/i18n/language';
import { compact } from '@/play/cash';
import { usePredictSummary } from '@/play/betMode';
import { iconFor } from '@/theme/icons';
import { useSession } from '@/state/session';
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

/** What the More menu lists. Signed out has fewer. */
export function useMoreLinks(): { label: string; path: string; icon: keyof typeof MaterialIcons.glyphMap }[] {
  const { signedIn } = useSession();
  return signedIn ? [
    { label: tr('Account'), path: '/account', icon: 'account-circle' },
    { label: tr('My picks'), path: '/betting/bets', icon: 'receipt-long' },
    { label: tr('Points and wallet'), path: '/points', icon: 'account-balance-wallet' },
    { label: tr('Notifications'), path: '/account/alerts', icon: 'notifications' },
    { label: tr('Invite friends'), path: '/invite', icon: 'person-add' },
    { label: tr('Language'), path: '/account/language', icon: 'translate' },
    { label: tr('Plans'), path: '/account/plans', icon: 'workspace-premium' },
  ] : [
    { label: tr('Sign in'), path: '/sign-in', icon: 'login' },
    { label: tr('Language'), path: '/account/language', icon: 'translate' },
    { label: tr('Plans'), path: '/account/plans', icon: 'workspace-premium' },
  ];
}

function MoreMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const links = useMoreLinks();
  const server = useNavigation()?.menus?.more;
  const insets = useSafeAreaInsets();
  const sections: { id: string; title?: string; items: NavItem[] }[] = server?.sections?.length
    ? server.sections
    : [{ id: 'more', items: links.map(l => ({ id: l.path, label: l.label, icon: l.icon, kind: 'route' as const, route: l.path })) }];
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={tr('Close')}>
        <View style={[styles.panel, { marginTop: insets.top + 56 }]} role="menu">
          {sections.map(sec => (
            <View key={sec.id}>
              {sec.title ? <Text style={styles.sectionTitle}>{sec.title}</Text> : null}
              {sec.items.map(l => (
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
        </View>
      </Pressable>
    </Modal>
  );
}

/**
 * `wide` names the menu "More"; a phone shows ☰. `menu` is false where the page already has its own ☰ (the
 * narrow website), which lists these same links itself.
 */
export function HeaderActions({ wide = false, menu = true }: { wide?: boolean; menu?: boolean }) {
  const [open, setOpen] = useState(false);
  const code = useCode();
  const own = useBadge();
  // The server says which buttons there are and what they say; before it answers, the built-in set.
  const actions = useNavigation()?.header?.actions;
  const by = (id: string) => actions?.find(x => x.id === id);
  const search = actions ? by('search') : { id: 'search', route: '/search' };
  const lang = actions ? by('language') : { id: 'language', label: code, route: '/account/language' };
  const balance = actions ? by('balance') : own ? { id: 'balance', label: own, route: '/points' } : undefined;
  const more = actions ? by('menu') : { id: 'menu', label: tr('Menu'), wideLabel: tr('More') };
  return (
    <View style={styles.wrap}>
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
            accessibilityRole="button" accessibilityLabel={(wide ? more.wideLabel : more.label) ?? tr('Menu')} accessibilityState={{ expanded: open }}
            style={wide ? styles.more : styles.icon} onPress={() => setOpen(true)}
          >
            {wide ? <><Text style={styles.moreText}>{more.wideLabel ?? tr('More')}</Text><MaterialIcons name="expand-more" size={18} color={colors.text} /></> : <MaterialIcons name="menu" size={28} color={colors.text} />}
          </Pressable>
          <MoreMenu open={open} onClose={() => setOpen(false)} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  pill: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, paddingHorizontal: spacing.m, paddingVertical: spacing.xs + 2, backgroundColor: colors.surface, maxWidth: 170 },
  pillText: { ...typography.mono, color: colors.text, fontSize: sizes.xs },
  more: { flexDirection: 'row', alignItems: 'center', gap: 2, borderWidth: 1, borderColor: colors.brand, borderRadius: radius.md, paddingVertical: spacing.s, paddingLeft: spacing.l, paddingRight: spacing.m },
  moreText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'flex-end', paddingHorizontal: spacing.l },
  panel: { minWidth: 230, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderHi, paddingVertical: spacing.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, paddingHorizontal: spacing.l, paddingVertical: spacing.m },
  sectionTitle: { color: colors.textDim, fontSize: sizes.xs, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1, paddingHorizontal: spacing.l, paddingTop: spacing.s },
  rowDetail: { color: colors.textMuted, fontSize: sizes.xs },
  badge: { color: colors.text, fontSize: sizes.xs, fontWeight: '800', backgroundColor: colors.brand, borderRadius: 10, paddingHorizontal: 6, overflow: 'hidden' },
  rowText: { color: colors.text, fontSize: sizes.m, fontWeight: '600' },
});
