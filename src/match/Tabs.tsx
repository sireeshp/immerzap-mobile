/** Match reads behind tabs, so stats, analysis, players and wickets are one tap away instead of a long scroll. */
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing } from '@/theme/tokens';

/** Other parts of the screen ask for a tab to be opened (and scrolled into view), such as an "Ask AI about this" button. */
let want: { id: string; n: number } | null = null;
const watchers = new Set<() => void>();
export const showTab = (id: string) => { want = { id, n: (want?.n ?? 0) + 1 }; watchers.forEach(w => w()); };
const useWanted = () => useSyncExternalStore(l => { watchers.add(l); return () => { watchers.delete(l); }; }, () => want, () => want);

/** The screen's scroller, so a requested tab can be brought to the top. */
let scroller: { scrollTo: (y: number) => void; y: () => number } | null = null;
export const registerScroller = (s: typeof scroller) => { scroller = s; };

export interface MatchTab { id: string; label: string; nodes: ReactNode[] }

export function MatchTabs({ tabs }: { tabs: MatchTab[] }) {
  const shown = tabs.filter(t => t.nodes.length);
  const [id, setId] = useState<string | undefined>(undefined);
  const box = useRef<ComponentRef<typeof View>>(null);
  const w = useWanted();
  const seen = useRef(w?.n ?? 0);
  const has = (t: string) => shown.some(x => x.id === t);
  useEffect(() => {
    if (!w || w.n === seen.current) return;
    seen.current = w.n;
    if (!has(w.id)) return;
    setId(w.id);
    // After it opens, bring the tabs to the top of the screen.
    setTimeout(() => box.current?.measure((_x, _y, _w, _h, _px, pageY) => { if (scroller) scroller.scrollTo(Math.max(0, scroller.y() + pageY - 150)); }), 60);
  });
  if (!shown.length) return null;
  const cur = shown.find(t => t.id === id) ?? shown[0]!;
  return (
    <View ref={box} style={{ gap: spacing.m }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bar} accessibilityRole="tablist">
        {shown.map(t => (
          <Pressable key={t.id} accessibilityRole="tab" accessibilityState={{ selected: t.id === cur.id }} style={[styles.tab, t.id === cur.id && styles.on]} onPress={() => setId(t.id)}>
            <Text style={[styles.text, t.id === cur.id && styles.textOn]}>{t.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ gap: spacing.m }}>{cur.nodes}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: spacing.s, paddingVertical: 2 },
  tab: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: spacing.l, paddingVertical: 9 },
  on: { borderColor: colors.brand, backgroundColor: `${colors.brand}22` },
  text: { color: colors.textMuted, fontSize: sizes.s, fontWeight: '700' },
  textOn: { color: colors.text },
});
