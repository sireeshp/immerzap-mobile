/** Match reads behind tabs, so stats, analysis, players and wickets are one tap away instead of a long scroll. */
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing } from '@/theme/tokens';

/** Other parts of the screen ask for a tab to be opened (and scrolled into view), such as an "Ask AI about this" button. */
let want: { id: string; n: number; at: number } | null = null;
const watchers = new Set<() => void>();
export const showTab = (id: string) => { want = { id, n: (want?.n ?? 0) + 1, at: Date.now() }; watchers.forEach(w => w()); };
const useWanted = () => useSyncExternalStore(l => { watchers.add(l); return () => { watchers.delete(l); }; }, () => want, () => want);

/** The screen's scroller, so a requested tab can be brought to the top. */
let scroller: { scrollTo: (y: number) => void; y: () => number } | null = null;
export const registerScroller = (s: typeof scroller) => { scroller = s; };

/** `alias`: other ids that open this tab ("Ask AI about this" opens Stats & AI). */
export interface MatchTab { id: string; label: string; nodes: ReactNode[]; alias?: string[] }

export function MatchTabs({ tabs, bar = 'pills' }: { tabs: MatchTab[]; bar?: 'pills' | 'main' }) {
  const shown = tabs.filter(t => t.nodes.length);
  const [id, setId] = useState<string | undefined>(undefined);
  const box = useRef<ComponentRef<typeof View>>(null);
  const w = useWanted();
  // A tab that mounts just after the request (it lives inside the tab that opened) still takes it.
  const seen = useRef(w && Date.now() - w.at < 1500 ? w.n - 1 : (w?.n ?? 0));
  const find = (t: string) => shown.find(x => x.id === t || x.alias?.includes(t));
  useEffect(() => {
    if (!w || w.n === seen.current) return;
    seen.current = w.n;
    const hit = find(w.id);
    if (!hit) return;
    setId(hit.id);
    // After it opens, bring the tabs to the top of the screen.
    setTimeout(() => box.current?.measure((_x, _y, _w, _h, _px, pageY) => { if (scroller) scroller.scrollTo(Math.max(0, scroller.y() + pageY - 150)); }), 60);
  });
  if (!shown.length) return null;
  const cur = shown.find(t => t.id === id) ?? shown[0]!;
  return (
    <View ref={box} style={{ gap: spacing.m }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.bar, bar === 'main' && styles.mainBar]} accessibilityRole="tablist">
        {shown.map(t => (
          <Pressable key={t.id} accessibilityRole="tab" accessibilityState={{ selected: t.id === cur.id }} style={[styles.tab, bar === 'main' && styles.main, t.id === cur.id && (bar === 'main' ? styles.mainOn : styles.on)]} onPress={() => setId(t.id)}>
            <Text numberOfLines={1} style={[styles.text, t.id === cur.id && styles.textOn]}>{t.label}</Text>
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
  // The four or five main tabs: plain words with an underline, each on one line, scrolling sideways when the screen is narrow.
  mainBar: { flexGrow: 1, gap: spacing.m, justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.border },
  main: { flexShrink: 0, borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent', paddingHorizontal: 2, paddingVertical: spacing.s, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  mainOn: { borderBottomColor: colors.brand },
  on: { borderColor: colors.brand, backgroundColor: `${colors.brand}22` },
  text: { color: colors.textMuted, fontSize: sizes.s, fontWeight: '700' },
  textOn: { color: colors.text },
});
