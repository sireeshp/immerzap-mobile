import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useFeatures } from '@/api/client';
import { api } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { highlights, priceOf, useTiers } from '@/billing/plans';
import { Button, Field, go, Loading, money, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { buyPlan, loadStorePlans } from '@/purchases/store';
import { openPayment } from '@/shop/api';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

/** What the server says this purchase comes to. Optional: until it answers, the plan's own price is shown. */
interface Quote { subtotalMinor?: number; discountMinor?: number; taxMinor?: number; totalMinor: number; currency: string; promoCode?: { code: string; label?: string } | null; renewsOn?: string; message?: string }

function Checkout() {
  const { plan: planId = '' } = useLocalSearchParams<{ plan?: string }>();
  const { tier } = useSession();
  const features = useFeatures();
  const client = useQueryClient();
  const tiers = useTiers();
  const [code, setCode] = useState('');
  const [applied, setApplied] = useState('');
  const [voucher, setVoucher] = useState('');
  const plan = tiers.data?.tiers.find(t => t.planId === planId);
  const current = tiers.data?.tiers.find(t => t.planId === tier);
  const lower = !!plan && !!current && plan.price_minor_units < current.price_minor_units;
  const store = useQuery({ queryKey: ['store-plans'], queryFn: loadStorePlans, enabled: Platform.OS !== 'web' && features.purchase_store_iap === true, retry: false });
  const listed = store.data?.find(p => p.productId === planId);
  const web = Platform.OS === 'web' && features.purchase_web_checkout === true;

  // The server confirms the price. An older server has no quote: show the plan's price instead.
  const quote = useQuery({
    queryKey: ['plan-quote', planId, applied],
    enabled: !!plan && !lower && (web || !!listed),
    retry: false,
    queryFn: async (): Promise<Quote | null> => {
      try { return await api<Quote>('/me/subscription/quote', { body: { planId, ...(applied ? { promoCode: applied } : {}) } }); } catch (e) {
        if (applied) throw e;
        return null;
      }
    },
  });
  const q = quote.data;

  const redeem = useMutation({
    mutationFn: () => api<{ granted: string }>('/me/bundles/redeem', { body: { code: voucher.trim() } }),
    onSuccess: async () => { setVoucher(''); await client.invalidateQueries({ queryKey: ['subscription'] }); await refreshAccount().catch(() => undefined); },
  });

  const confirm = useMutation({
    mutationFn: async () => {
      if (!plan) return;
      if (!web && listed) { await buyPlan(listed); go(`/account/checkout/done?plan=${encodeURIComponent(planId)}`); return; }
      const r = await api<{ checkoutUrl?: string }>(lower ? '/me/subscription/downgrade' : '/me/subscription/upgrade', { method: 'POST', body: { planId, ...(applied ? { promoCode: applied } : {}) } });
      if (r.checkoutUrl) {
        if (typeof window !== 'undefined') window.location.assign(r.checkoutUrl); else await openPayment(r.checkoutUrl);
        return;
      }
      go(`/account/checkout/done?plan=${encodeURIComponent(planId)}`);
    },
  });

  if (tiers.isLoading) return <Loading />;
  if (!plan) return <><Muted>{tr('That plan was not found.')}</Muted><Button secondary label={tr('SEE PLANS')} onPress={() => go('/account/plans')} /></>;
  if (!web && !listed && !store.isLoading) return <><Muted>{tr('Subscriptions are not available in this store yet.')}</Muted><Button secondary label={tr('SEE PLANS')} onPress={() => go('/account/plans')} /></>;

  const currency = q?.currency ?? plan.currency;
  const fmt = (minor: number) => money(minor, currency);
  const subtotal = q?.subtotalMinor ?? plan.price_minor_units;
  const total = q?.totalMinor ?? plan.price_minor_units;
  const shown = listed?.price ?? (q ? fmt(total) : priceOf(plan));
  const pays = lower ? false : total > 0;

  return (
    <>
      <View style={styles.box}>
        <Text style={styles.eyebrow}>{tr('YOU ARE BUYING')}</Text>
        <Text style={styles.name}>{`${plan.name} ${tr('plan')}`}</Text>
        <Text style={styles.note}>{tr('Monthly subscription. Cancel any time; it stays until the end of the period you paid for.')}</Text>
        <View style={styles.rule} />
        {highlights(plan, 5).map(f => <Text key={f} style={styles.feature}>{`✓  ${f}`}</Text>)}
      </View>

      {web && quote.data !== undefined ? (
        <View style={styles.box}>
          <Text style={styles.eyebrow}>{tr('PROMO CODE')}</Text>
          <Field label={tr('Code')} value={code} onChangeText={setCode} autoCapitalize="characters" />
          <Problem error={quote.error} />
          {applied ? <Text style={styles.note}>{`${applied}${q?.promoCode?.label ? ` · ${q.promoCode.label}` : ''}`}</Text> : null}
          <Button secondary label={applied ? tr('REMOVE CODE') : tr('APPLY')} disabled={!applied && !code.trim()} onPress={() => { if (applied) { setApplied(''); setCode(''); } else setApplied(code.trim()); }} />
        </View>
      ) : null}

      <View style={styles.box}>
        <Text style={styles.eyebrow}>{tr('SUMMARY')}</Text>
        <View style={styles.row}><Text style={styles.label}>{`${plan.name} · ${tr('1 month')}`}</Text><Text style={styles.value}>{listed?.price ?? fmt(subtotal)}</Text></View>
        {q?.discountMinor ? <View style={styles.row}><Text style={styles.label}>{tr('Discount')}</Text><Text style={styles.value}>{`− ${fmt(q.discountMinor)}`}</Text></View> : null}
        {q?.taxMinor ? <View style={styles.row}><Text style={styles.label}>{tr('Tax')}</Text><Text style={styles.value}>{fmt(q.taxMinor)}</Text></View> : null}
        <View style={styles.rule} />
        <View style={styles.row}><Text style={styles.total}>{tr('Total today')}</Text><Text style={styles.total}>{lower ? tr('No charge now') : shown}</Text></View>
        {q?.renewsOn ? <Text style={styles.note}>{`${tr('Renews')} ${q.renewsOn}`}</Text> : null}
        {pays && web ? <Text style={styles.note}>{tr('You pay on Stripe’s secure page. Taxes and the payment methods you can use are shown there.')}</Text> : null}
        {lower ? <Text style={styles.note}>{tr('You move to this plan at the end of your current period.')}</Text> : null}
      </View>

      <Problem error={confirm.error ?? store.error} />
      <Button
        label={lower ? tr('CONFIRM CHANGE') : pays ? `${tr('CONFIRM AND PAY')} ${shown}` : tr('CONFIRM')}
        busy={confirm.isPending || quote.isFetching} onPress={() => confirm.mutate()}
      />
      <Button secondary label={tr('BACK TO PLANS')} onPress={() => go('/account/plans')} />

      <View style={styles.box}>
        <Text style={styles.eyebrow}>{tr('GIFT CARD OR VOUCHER')}</Text>
        <Text style={styles.note}>{tr('Have a code from a gift card or voucher? Redeem it here first.')}</Text>
        <Field label={tr('Code')} value={voucher} onChangeText={v => { setVoucher(v); redeem.reset(); }} autoCapitalize="characters" />
        <Problem error={redeem.error} />
        {redeem.data ? <Text style={styles.note}>{`${tr('Done. Your')} ${redeem.data.granted} ${tr('is active.')}`}</Text> : null}
        <Button secondary label={tr('REDEEM')} disabled={!voucher.trim()} busy={redeem.isPending} onPress={() => redeem.mutate()} />
      </View>
    </>
  );
}

export default function CheckoutScreen() {
  return (
    <Screen title={tr('Checkout')}>
      <SignedIn why={tr('Sign in to subscribe.')}><Checkout /></SignedIn>
    </Screen>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.ink, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.l, gap: spacing.s },
  eyebrow: { color: colors.textDim, fontSize: sizes.xs, ...typography.eyebrow },
  name: { color: colors.text, fontSize: sizes.l, ...typography.display },
  note: { color: colors.textMuted, fontSize: sizes.s },
  feature: { color: colors.text, fontSize: sizes.s },
  rule: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.m },
  label: { color: colors.text, fontSize: sizes.s, flex: 1 },
  value: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  total: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
});
