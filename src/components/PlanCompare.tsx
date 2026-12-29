/** The plans side by side: what each one includes, built from the server's feature lists. */
import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export interface ComparedTier { planId: string; name: string; features: string[]; monthlyCredits?: number }

/** One row per feature. A plan has its own, and those of the plans it says it holds everything of. */
export function compare(tiers: ComparedTier[]): { label: string; values: (boolean | string)[] }[] {
  const has: Set<string>[] = [];
  tiers.forEach((tier, i) => {
    const own = tier.features.filter(f => !/^everything in /i.test(f) && !/ai credits/i.test(f));
    const inherits = tier.features.some(f => /^everything in /i.test(f));
    has.push(new Set([...(inherits && i > 0 ? has[i - 1]! : []), ...own]));
  });
  const rows: { label: string; values: (boolean | string)[] }[] = [...new Set(has.flatMap(s => [...s]))]
    .map(label => ({ label, values: has.map(s => s.has(label)) }));
  if (tiers.some(t => t.monthlyCredits)) {
    rows.push({ label: 'AI credits a month', values: tiers.map(t => (t.monthlyCredits ? String(t.monthlyCredits) : false)) });
  }
  return rows;
}

/** The server's own table, one value per planId. */
export interface Comparison { label: string; values: Record<string, boolean | number | string> }

export const ordered = (tiers: ComparedTier[], rows: Comparison[]) => rows.map(r => ({
  label: r.label,
  values: tiers.map(t => { const v = r.values[t.planId]; return typeof v === 'number' ? (v ? String(v) : false) : v ?? false; }),
}));

export interface PlanAction { label: string; onPress?: () => void; busy?: boolean; disabled?: boolean }

const COL = 118;
const LABEL = 168;
const HEAD = 92;
const ROW = 48;
const FOOT = 64;

/**
 * The comparison, with everything about a plan inside it: its name, price, a "Most purchased" mark from the server, and a button
 * at the foot of its column. It scrolls sideways when the screen is narrower than the table; tapping a plan's heading selects it.
 */
export function PlanCompare({ tiers, current, rows, selected, onSelect, prices, badges, actions }: {
  tiers: ComparedTier[]; current?: string; rows?: Comparison[];
  selected?: string; onSelect?: (planId: string) => void;
  prices?: Record<string, string>; badges?: Record<string, string>; actions?: Record<string, PlanAction | undefined>;
}) {
  const [room, setRoom] = useState(0);
  const least = LABEL + tiers.length * COL;
  const overflow = room > 0 && room < least;
  const tableWidth = Math.max(least, room);
  const colWidth = (tableWidth - LABEL) / tiers.length;
  const lines = rows?.length ? ordered(tiers, rows) : compare(tiers);
  const on = (i: number) => (tiers[i]!.planId === selected ? styles.picked : tiers[i]!.planId === current ? styles.mine : null);
  return (
    <View style={{ width: '100%' }} onLayout={e => setRoom(Math.floor(e.nativeEvent.layout.width))}>
    <ScrollView horizontal scrollEnabled={overflow} showsHorizontalScrollIndicator={overflow} accessibilityLabel={tr('Plan comparison')}>
      <View style={[styles.table, { width: tableWidth, flexDirection: 'row' }]}>
        {/* One column per plan, so a heading, its ticks and its button always line up. */}
        <View style={{ width: LABEL, flexShrink: 0 }}>
          <View style={[styles.headCell, { height: HEAD }]}><Text style={styles.label}>{tr('Compare')}</Text></View>
          {lines.map(row => <View key={row.label} style={[styles.line, styles.cell, { height: ROW, alignItems: 'flex-start' }]}><Text style={styles.label} numberOfLines={2}>{row.label}</Text></View>)}
          {actions ? <View style={[styles.line, { height: FOOT }]} /> : null}
        </View>
        {tiers.map((t, i) => {
          const a = actions?.[t.planId];
          return (
            <View key={t.planId} style={[{ width: colWidth, flexShrink: 0 }, on(i)]}>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: t.planId === selected }} accessibilityLabel={t.name} onPress={() => onSelect?.(t.planId)} style={[styles.cell, styles.headCell, { height: HEAD }]}>
                {badges?.[t.planId] ? <Text style={styles.badge} numberOfLines={1}>{badges[t.planId]}</Text> : <View style={{ height: 18 }} />}
                <Text style={styles.head} numberOfLines={1}>{t.name}</Text>
                {prices?.[t.planId] ? <Text style={styles.price} numberOfLines={1}>{prices[t.planId]}</Text> : null}
              </Pressable>
              {lines.map(row => {
                const v = row.values[i];
                return (
                  <View key={row.label} style={[styles.line, styles.cell, { height: ROW }]} accessibilityLabel={`${t.name}, ${row.label}: ${v === true ? 'yes' : v || 'no'}`}>
                    {typeof v === 'string' ? <Text style={styles.value}>{v}</Text>
                      : <MaterialIcons name={v ? 'check' : 'remove'} size={18} color={v ? colors.brand : colors.textDim} />}
                  </View>
                );
              })}
              {actions ? (
                <View style={[styles.line, styles.cell, { height: FOOT }]}>
                  {a ? (
                    a.onPress ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={`${a.label} ${t.name}`} disabled={a.disabled || a.busy} onPress={a.onPress} style={[styles.buy, (a.disabled || a.busy) && { opacity: 0.5 }]}>
                        <Text style={styles.buyText} numberOfLines={1}>{a.busy ? '…' : a.label}</Text>
                      </Pressable>
                    ) : <Text style={styles.value}>{a.label}</Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  table: { backgroundColor: colors.ink, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  line: { borderTopWidth: 1, borderTopColor: colors.border },
  label: { color: colors.text, fontSize: sizes.s, paddingVertical: spacing.s, paddingHorizontal: spacing.xs, flexShrink: 0 },
  cell: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.s, flexShrink: 0 },
  headCell: { justifyContent: 'center', alignItems: 'center', gap: 2 },
  head: { color: colors.text, fontSize: sizes.s, ...typography.eyebrow },
  price: { color: colors.textMuted, fontSize: sizes.xs },
  badge: { color: colors.textInverse, backgroundColor: colors.win, fontSize: 10, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.pill, overflow: 'hidden' },
  value: { color: colors.text, fontSize: sizes.s },
  mine: { backgroundColor: colors.surface },
  picked: { backgroundColor: `${colors.brand}22` },
  buy: { backgroundColor: colors.brand, borderRadius: radius.pill, paddingHorizontal: spacing.m, paddingVertical: spacing.s, minWidth: 90, alignItems: 'center' },
  buyText: { color: colors.textInverse, fontSize: sizes.xs, ...typography.eyebrow },
});
