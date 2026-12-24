/** A short line from the live stream ("Correct! +50 pts"), shown over any screen, gone in a few seconds. */
import { useEffect, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { go } from '@/components/ui';
import { colors, radius, sizes, spacing } from '@/theme/tokens';

export interface Toast { id: number; text: string; to?: string; tone?: 'good' | 'bad' | 'info' }
let items: Toast[] = [];
let next = 1;
const watchers = new Set<() => void>();
const emit = () => watchers.forEach(w => w());

export function showToast(text: string, to?: string, tone: Toast['tone'] = 'info') {
  // The same line twice in a row is the same news.
  if (items.some(t => t.text === text)) return;
  items = [...items.slice(-2), { id: next++, text, to, tone }];
  emit();
}
const dismiss = (id: number) => { items = items.filter(t => t.id !== id); emit(); };
const useToasts = () => useSyncExternalStore(l => { watchers.add(l); return () => { watchers.delete(l); }; }, () => items, () => items);

function Line({ t }: { t: Toast }) {
  useEffect(() => { const h = setTimeout(() => dismiss(t.id), 6000); return () => clearTimeout(h); }, [t.id]);
  const tint = t.tone === 'good' ? colors.betting : t.tone === 'bad' ? colors.live : colors.brand;
  return (
    <Pressable accessibilityRole="alert" style={[styles.toast, { borderColor: tint }]} onPress={() => { dismiss(t.id); if (t.to) go(t.to); }}>
      <Text style={styles.text}>{t.text}</Text>
    </Pressable>
  );
}

export function Toasts() {
  const list = useToasts();
  if (!list.length) return null;
  return (
    <SafeAreaView edges={['top']} pointerEvents="box-none" style={styles.wrap}>
      <View pointerEvents="box-none" style={styles.col}>{list.map(t => <Line key={t.id} t={t} />)}</View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 50, alignItems: 'center' },
  col: { gap: spacing.s, padding: spacing.m, maxWidth: 520, width: '100%' },
  toast: { backgroundColor: colors.surfaceHi, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: spacing.l, paddingVertical: spacing.m },
  text: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
});
