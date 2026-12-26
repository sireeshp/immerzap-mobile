/** The plans side by side: what each one includes, built from the server's feature lists. */
import { MaterialIcons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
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

export function PlanCompare({ tiers, current, rows }: { tiers: ComparedTier[]; current?: string; rows?: Comparison[] }) {
  const mine = (i: number) => (tiers[i]!.planId === current ? styles.mine : null);
  return (
    <View style={styles.table} accessibilityLabel={tr('Plan comparison')}>
      <View style={styles.row}>
        <Text style={styles.label}>{tr('Compare')}</Text>
        {tiers.map((t, i) => <Text key={t.planId} style={[styles.cell, styles.head, mine(i)]} numberOfLines={1}>{t.name}</Text>)}
      </View>
      {(rows?.length ? ordered(tiers, rows) : compare(tiers)).map(row => (
        <View key={row.label} style={[styles.row, styles.line]}>
          <Text style={styles.label}>{row.label}</Text>
          {row.values.map((v, i) => (
            <View key={tiers[i]!.planId} style={[styles.cell, mine(i)]} accessibilityLabel={`${tiers[i]!.name}, ${row.label}: ${v === true ? 'yes' : v || 'no'}`}>
              {typeof v === 'string' ? <Text style={styles.value}>{v}</Text>
                : <MaterialIcons name={v ? 'check' : 'remove'} size={18} color={v ? colors.brand : colors.textDim} />}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  table: { backgroundColor: colors.ink, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.s },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  line: { borderTopWidth: 1, borderTopColor: colors.border },
  label: { flex: 2, color: colors.text, fontSize: sizes.xs, paddingVertical: spacing.s, paddingHorizontal: spacing.xs },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', textAlign: 'center', paddingVertical: spacing.s },
  head: { color: colors.text, fontSize: sizes.xs, ...typography.eyebrow },
  value: { color: colors.text, fontSize: sizes.xs },
  mine: { backgroundColor: colors.surface },
});
