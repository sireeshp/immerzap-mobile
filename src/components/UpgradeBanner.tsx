/** Top of Home: what the next plan up adds, for everyone who is not already on the top one. */
import { MaterialIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { useFeatures } from '@/api/client';
import { go } from '@/components/ui';
import { compare, type ComparedTier } from '@/components/PlanCompare';
import { trialDaysLeft, trialLine, type TrialState } from '@/billing/plans';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import { useRoomy } from '@/theme/roomy';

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

const HIDE_KEY = 'immerzap.upgrade.hidden';
const HIDE_DAYS = 7;
/** Closing the banner hides that plan's offer on this device for a week. */
function hiddenFor(planId: string): boolean {
  try {
    const raw = Platform.OS === 'web' ? (typeof localStorage !== 'undefined' ? localStorage.getItem(HIDE_KEY) : null)
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      : (require('expo-secure-store') as { getItem: (k: string) => string | null }).getItem(HIDE_KEY);
    const v = raw ? JSON.parse(raw) as { plan?: string; at?: number } : null;
    return !!v && v.plan === planId && Date.now() - (v.at ?? 0) < HIDE_DAYS * 86_400_000;
  } catch { return false; }
}
function hide(planId: string) {
  const value = JSON.stringify({ plan: planId, at: Date.now() });
  try {
    if (Platform.OS === 'web') localStorage.setItem(HIDE_KEY, value);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    else (require('expo-secure-store') as { setItem: (k: string, v: string) => void }).setItem(HIDE_KEY, value);
  } catch { /* not kept: it comes back next time */ }
}

export function UpgradeBanner() {
  const [closed, setClosed] = useState(false);
  const { tier, signedIn } = useSession();
  const sub = useQuery({ queryKey: ['subscription'], enabled: signedIn, retry: false, staleTime: 120_000, queryFn: () => api<{ trial?: TrialState | null }>('/me/subscription') });
  const { gutter } = useRoomy();
  const features = useFeatures();
  const tiers = useQuery({ queryKey: ['tiers'], queryFn: () => api<{ tiers: Tier[] }>('/subscriptions/tiers'), staleTime: 300_000 });
  if (features.subscriptions === false || !tiers.data?.tiers?.length) return null;
  const trial = sub.data?.trial?.active ? sub.data.trial : null;
  if (trial) {
    const left = trialDaysLeft(trial);
    return (
      <View style={[styles.page, { paddingHorizontal: gutter }]}>
        <View style={styles.bar}>
          <MaterialIcons name="hourglass-top" size={26} color={colors.brand} />
          <View style={{ flex: 1, minWidth: 180 }}>
            <Text style={styles.title}>{`${left} ${left === 1 ? tr('day') : tr('days')} ${tr('left in your free trial')}`}</Text>
            <Text style={styles.detail}>{trialLine(trial)}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={tr('Manage your plan')} onPress={() => go('/account/billing')} style={styles.button}>
            <Text style={styles.buttonText}>{tr('MANAGE')}</Text>
          </Pressable>
        </View>
      </View>
    );
  }
  const next = nextPlan(tiers.data.tiers, tier);
  if (!next) return null;
  const { plan, gains } = next;
  if (closed || hiddenFor(plan.planId)) return null;
  return (
    <View style={[styles.page, { paddingHorizontal: gutter }]}>
    <View style={styles.bar}>
      <MaterialIcons name="workspace-premium" size={26} color={colors.brand} />
      <View style={{ flex: 1, minWidth: 100 }}>
        <Text style={styles.title}>{`${tr('Upgrade to')} ${plan.name}${plan.display ? ` · ${plan.display}` : ''}`}</Text>
        {gains.length ? <Text style={styles.detail} numberOfLines={2}>{gains.join(' · ')}</Text> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${tr('Upgrade to')} ${plan.name}`} onPress={() => go(`/account/plans?plan=${encodeURIComponent(plan.planId)}`)} style={styles.button}>
        <Text style={styles.buttonText}>{tr('UPGRADE')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={tr('Close')} hitSlop={12} onPress={() => { hide(plan.planId); setClosed(true); }} style={styles.close}>
        <MaterialIcons name="close" size={20} color={colors.textMuted} />
      </Pressable>
    </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 1400, alignSelf: 'center', paddingTop: spacing.m },
  bar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.m, padding: spacing.m, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.brand, borderRadius: radius.md },
  title: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  detail: { color: colors.textMuted, fontSize: sizes.s, marginTop: 2 },
  button: { backgroundColor: colors.brand, borderRadius: radius.pill, paddingHorizontal: spacing.l, paddingVertical: spacing.s },
  close: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: colors.textInverse, fontSize: sizes.s, ...typography.eyebrow },
});
