/** Top of Home: what the next plan up adds, for everyone who is not already on the top one. */
import { MaterialIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { useFeatures } from '@/api/client';
import { go } from '@/components/ui';
import { compare, type ComparedTier } from '@/components/PlanCompare';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

type Tier = ComparedTier & { price_minor_units: number; display?: string };

/** The plan one step above this one, and up to two things it has that this one does not. */
export function nextPlan(tiers: Tier[], current: string): { plan: Tier; gains: string[] } | undefined {
  const sorted = [...tiers].sort((a, b) => a.price_minor_units - b.price_minor_units);
  const at = sorted.findIndex(t => t.planId === current);
  const plan = sorted[at + 1];
  if (!plan || (at < 0 && !plan.price_minor_units)) return undefined;
  const rows = compare(sorted);
  const mine = at < 0 ? 0 : at;
  const theirs = at + 1;
  const gains = rows.filter(r => r.values[theirs] && !r.values[mine]).map(r => (typeof r.values[theirs] === 'string' ? `${r.label}: ${r.values[theirs]}` : r.label)).slice(0, 2);
  return { plan, gains };
}

export function UpgradeBanner() {
  const { tier } = useSession();
  const features = useFeatures();
  const tiers = useQuery({ queryKey: ['tiers'], queryFn: () => api<{ tiers: Tier[] }>('/subscriptions/tiers'), staleTime: 300_000 });
  if (features.subscriptions === false || !tiers.data?.tiers?.length) return null;
  const next = nextPlan(tiers.data.tiers, tier);
  if (!next) return null;
  const { plan, gains } = next;
  return (
    <View style={styles.bar}>
      <MaterialIcons name="workspace-premium" size={26} color={colors.brand} />
      <View style={{ flex: 1, minWidth: 180 }}>
        <Text style={styles.title}>{`${tr('Upgrade to')} ${plan.name}${plan.display ? ` · ${plan.display}` : ''}`}</Text>
        {gains.length ? <Text style={styles.detail} numberOfLines={2}>{gains.join(' · ')}</Text> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${tr('Upgrade to')} ${plan.name}`} onPress={() => go(`/account/plans?plan=${encodeURIComponent(plan.planId)}`)} style={styles.button}>
        <Text style={styles.buttonText}>{tr('UPGRADE')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.m, margin: spacing.m, padding: spacing.m, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.brand, borderRadius: radius.md },
  title: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  detail: { color: colors.textMuted, fontSize: sizes.s, marginTop: 2 },
  button: { backgroundColor: colors.brand, borderRadius: radius.pill, paddingHorizontal: spacing.l, paddingVertical: spacing.s },
  buttonText: { color: colors.textInverse, fontSize: sizes.s, ...typography.eyebrow },
});
