/** A match moment from the server ("Innings break: confirm your picks"): a card over any screen until it is used or dismissed. */
import { matchTab } from '@/match/tabName';
import { useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { appRoute } from '@/api/navigation';
import { go } from '@/components/ui';
import { colors, radius, sizes, spacing } from '@/theme/tokens';

export interface Moment { id: string; moment?: string; matchId?: string; title: string; body?: string; action?: { label?: string; route?: string; tab?: string; matchId?: string } }
let current: Moment | null = null;
const watchers = new Set<() => void>();
const set = (m: Moment | null) => { current = m; watchers.forEach(w => w()); };

export function showMoment(p: Record<string, any>, id: string) {
  if (!p?.title) return;
  set({ id, moment: p.moment, matchId: p.matchId, title: p.title, body: p.body, action: p.action });
}

/** Where the card's button goes: the match, on the tab the server named. */
export function momentRoute(m: Moment): string {
  const id = m.action?.matchId ?? m.matchId;
  if (!id) return m.action?.route ? appRoute(m.action.route) : '/';
  return `/match/${encodeURIComponent(id)}${m.action?.tab ? `?tab=${encodeURIComponent(matchTab(m.action.tab))}` : ''}`;
}

export function MomentBanner() {
  const m = useSyncExternalStore(l => { watchers.add(l); return () => { watchers.delete(l); }; }, () => current, () => current);
  if (!m) return null;
  return (
    <SafeAreaView edges={['top']} pointerEvents="box-none" style={styles.wrap}>
      <View style={styles.card} accessibilityRole="alert">
        <View style={styles.row}>
          <Text style={styles.title}>{m.title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={10} onPress={() => set(null)}><Text style={styles.x}>✕</Text></Pressable>
        </View>
        {m.body ? <Text style={styles.body}>{m.body}</Text> : null}
        <Pressable accessibilityRole="button" style={styles.btn} onPress={() => { set(null); go(momentRoute(m)); }}>
          <Text style={styles.btnText}>{m.action?.label ?? 'Open match'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', paddingHorizontal: spacing.m, zIndex: 60 },
  card: { width: '100%', maxWidth: 560, gap: spacing.s, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.brand, borderRadius: radius.lg, padding: spacing.m, marginTop: spacing.s },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.s },
  title: { color: colors.text, fontWeight: '800', fontSize: sizes.m, flexShrink: 1 },
  x: { color: colors.textMuted, fontSize: sizes.m },
  body: { color: colors.textMuted, fontSize: sizes.s },
  btn: { alignSelf: 'flex-start', backgroundColor: colors.brand, borderRadius: radius.md, paddingHorizontal: spacing.l, paddingVertical: spacing.s + 2 },
  btnText: { color: colors.text, fontWeight: '800', fontSize: sizes.s },
});
