import { MaterialIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFeatures } from '@/api/client';
import { AddonShop } from '@/billing/Manage';
import { highlights, priceOf, useTiers, type Tier } from '@/billing/plans';
import { PlanCompare } from '@/components/PlanCompare';
import { Button, go, Heading, Loading, Muted, Problem, requireSignIn, Screen, useLeaveIfDisabled } from '@/components/ui';
import { loadStorePlans, recoverPurchases } from '@/purchases/store';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

const MANAGE = Platform.OS === 'ios'
  ? 'https://apps.apple.com/account/subscriptions'
  : 'https://play.google.com/store/account/subscriptions?package=com.immerzap.mobile';

/** Plans: pick one. What it costs and the payment are on the next screen. */
export default function PlansScreen() {
  const { signedIn, tier } = useSession();
  const features = useFeatures();
  const tiers = useTiers();
  const store = useQuery({ queryKey: ['store-plans'], queryFn: loadStorePlans, enabled: signedIn && features.purchase_store_iap === true, retry: false });
  const { plan: wanted } = useLocalSearchParams<{ plan?: string }>();
  const [compare, setCompare] = useState(false);
  const [note, setNote] = useState('');
  useLeaveIfDisabled(tiers.error, store.error);

  const list = tiers.data?.tiers ?? [];
  const sellable = Platform.OS === 'web' ? features.purchase_web_checkout === true : !!store.data?.length;
  const current = list.find(t => t.planId === tier);
  const highlight = list.find(t => t.planId === wanted)?.planId ?? list.find(t => t.mostPurchased)?.planId;

  const choose = (t: Tier) => {
    if (!signedIn) return requireSignIn(false);
    go(`/account/checkout?plan=${encodeURIComponent(t.planId)}`);
  };

  return (
    <Screen title={tr('Plans')}>
      {tiers.isLoading ? <Loading /> : null}
      <Problem error={tiers.error ?? store.error} />
      <Muted>{current ? `${tr('You are on')} ${current.name}. ${tr('Pick a plan to see the price and pay.')}` : tr('Pick a plan to see the price and pay.')}</Muted>
      <View style={styles.grid}>
        {list.map(t => {
          const mine = t.planId === tier;
          const lower = !!current && t.price_minor_units < current.price_minor_units;
          const on = t.planId === highlight;
          return (
            <View key={t.planId} style={[styles.plan, on && styles.planOn, mine && styles.planMine]}>
              {t.mostPurchased ? <Text style={styles.badge}>{tr('MOST PURCHASED')}</Text> : <View style={{ height: 20 }} />}
              <Text style={styles.name}>{t.name}</Text>
              {t.tagline ? <Text style={styles.tag}>{t.tagline}</Text> : null}
              <Text style={styles.price}>{priceOf(t)}{t.price_minor_units ? <Text style={styles.per}>{` ${tr('/ month')}`}</Text> : null}</Text>
              <View style={styles.list}>
                {highlights(t).map(f => (
                  <View key={f} style={styles.line}>
                    <MaterialIcons name="check" size={16} color={colors.brand} />
                    <Text style={styles.feature}>{f}</Text>
                  </View>
                ))}
              </View>
              {mine ? <Text style={styles.here}>{tr('Your current plan')}</Text>
                : t.price_minor_units && sellable ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`${tr('Choose')} ${t.name}`} onPress={() => choose(t)} style={styles.choose}>
                    <Text style={styles.chooseText}>{lower ? `${tr('SWITCH TO')} ${t.name.toUpperCase()}` : tr('CHOOSE PLAN')}</Text>
                  </Pressable>
                ) : null}
            </View>
          );
        })}
      </View>
      {list.length && !sellable && !tiers.isLoading ? <Muted>{tr('Subscriptions are not available in this store yet.')}</Muted> : null}
      {note ? <Muted>{note}</Muted> : null}

      {list.length ? (
        <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: compare }} onPress={() => setCompare(c => !c)} style={styles.toggle}>
            <Text style={styles.toggleText}>{tr('Compare full details')}</Text>
            <MaterialIcons name={compare ? 'expand-less' : 'expand-more'} size={20} color={colors.text} />
          </Pressable>
          {compare ? <PlanCompare tiers={list} current={tier} rows={tiers.data?.comparison} selected={highlight} prices={Object.fromEntries(list.map(t => [t.planId, priceOf(t)]))} /> : null}
        </>
      ) : null}

      {signedIn ? (
        <>
          <Heading>{tr('Add-ons and credits')}</Heading>
          <AddonShop />
        </>
      ) : null}

      {signedIn && features.purchase_store_iap ? (
        <>
          <Button secondary label={tr('RESTORE PURCHASES')} onPress={async () => setNote((await recoverPurchases(true)) ? 'Purchases restored.' : 'Nothing to restore.')} />
          <Button secondary label={tr('MANAGE SUBSCRIPTION')} onPress={() => Linking.openURL(MANAGE)} />
        </>
      ) : null}
      {signedIn ? <Button secondary label={tr('BILLING AND INVOICES')} onPress={() => go('/account/billing')} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.m },
  plan: { flexGrow: 1, flexBasis: 240, minWidth: 220, maxWidth: 420, backgroundColor: colors.ink, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.l, gap: spacing.s },
  planOn: { borderColor: colors.brand, backgroundColor: colors.surface },
  planMine: { borderColor: colors.win },
  badge: { alignSelf: 'flex-start', color: colors.textInverse, backgroundColor: colors.win, fontSize: 10, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, overflow: 'hidden' },
  name: { color: colors.text, fontSize: sizes.l, ...typography.display },
  tag: { color: colors.textMuted, fontSize: sizes.s },
  price: { color: colors.text, fontSize: sizes.xl, fontWeight: '800', marginVertical: spacing.xs },
  per: { color: colors.textMuted, fontSize: sizes.s, fontWeight: '500' },
  list: { gap: spacing.xs, flexGrow: 1, marginBottom: spacing.m },
  line: { flexDirection: 'row', gap: spacing.s, alignItems: 'flex-start' },
  feature: { flex: 1, color: colors.text, fontSize: sizes.s },
  choose: { backgroundColor: colors.brand, borderRadius: radius.pill, paddingVertical: spacing.m, alignItems: 'center' },
  chooseText: { color: colors.textInverse, fontSize: sizes.s, ...typography.eyebrow },
  here: { color: colors.win, fontSize: sizes.s, fontWeight: '800', textAlign: 'center', paddingVertical: spacing.m },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingVertical: spacing.m },
  toggleText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
});
