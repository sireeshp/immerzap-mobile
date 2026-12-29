import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useFeatures } from '@/api/client';
import { api } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { highlights, priceOf, useTiers } from '@/billing/plans';
import { ScanCode } from '@/components/ScanCode';
import { Button, Field, go, Loading, money, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { buyPlan, loadStorePlans } from '@/purchases/store';
import { openPayment } from '@/shop/api';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

/** What the server says this purchase comes to. Optional: until it answers, the plan's own price is shown. */
interface Quote { subtotalMinor?: number; discountMinor?: number; taxMinor?: number; totalMinor: number; currency: string; promoCode?: { code: string; label?: string } | null; renewsOn?: string; message?: string;
  /** Card-first free trial: nothing is charged now, the first charge is on `firstChargeOn`. */
  trial?: { eligible: boolean; reason?: string; days?: number; endsOn?: string; firstChargeOn?: string; chargeDisplay?: string } | null }

function Checkout() {
  const { plan: planId = '' } = useLocalSearchParams<{ plan?: string }>();
  const { tier } = useSession();
  const features = useFeatures();
  const client = useQueryClient();
  const tiers = useTiers();
  const [code, setCode] = useState('');
  const [applied, setApplied] = useState('');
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

  // One box for every kind of code. A promo code is tried against the price first (it changes nothing),
  // and anything the price check does not know is redeemed as a gift card or voucher.
  const apply = useMutation({
    mutationFn: async (scanned?: string): Promise<{ kind: 'promo'; code: string } | { kind: 'voucher'; granted: string }> => {
      const c = (scanned ?? code).trim();
      if (web && quote.data !== undefined) {
        try { await api('/me/subscription/quote', { body: { planId, promoCode: c } }); return { kind: 'promo', code: c }; } catch { /* not a promo code */ }
      }
      const r = await api<{ granted: string }>('/me/bundles/redeem', { body: { code: c } });
      return { kind: 'voucher', granted: r.granted };
    },
    onSuccess: async r => {
      if (r.kind === 'promo') { setApplied(r.code); return; }
      setCode('');
      await client.invalidateQueries({ queryKey: ['subscription'] });
      await refreshAccount().catch(() => undefined);
    },
  });

  const confirm = useMutation({
    mutationFn: async () => {
      if (!plan) return;
      if (!web && listed) { await buyPlan(listed); go(`/account/checkout/done?plan=${encodeURIComponent(planId)}`); return; }
      const r = await api<{ checkoutUrl?: string }>(lower ? '/me/subscription/downgrade' : '/me/subscription/upgrade', { method: 'POST', body: { planId, ...(applied ? { promoCode: applied } : {}), ...(q?.trial?.eligible ? { trial: true } : {}) } });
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
  const trialInfo = lower ? null : q?.trial ?? null;
  const trial = trialInfo?.eligible && trialInfo.days ? { ...trialInfo, days: trialInfo.days } : null;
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

      <View style={styles.box}>
        <Text style={styles.eyebrow}>{tr('PROMO CODE, GIFT CARD OR VOUCHER')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.s }}>
          <View style={{ flex: 1 }}><Field label={tr('Code')} value={code} onChangeText={v => { setCode(v); apply.reset(); }} autoCapitalize="characters" editable={!applied} /></View>
          {!applied ? <ScanCode onCode={c => { setCode(c); apply.reset(); apply.mutate(c); }} /> : null}
        </View>
        <Problem error={apply.error ?? quote.error} />
        {applied ? <Text style={styles.note}>{`${applied}${q?.promoCode?.label ? ` · ${q.promoCode.label}` : ''}`}</Text> : null}
        {apply.data?.kind === 'voucher' ? <Text style={styles.note}>{`${tr('Done. Your')} ${apply.data.granted} ${tr('is active.')}`}</Text> : null}
        <Button secondary label={applied ? tr('REMOVE CODE') : tr('APPLY')} disabled={!applied && !code.trim()} busy={apply.isPending}
          onPress={() => { if (applied) { setApplied(''); setCode(''); apply.reset(); } else apply.mutate(); }} />
      </View>

      <View style={styles.box}>
        <Text style={styles.eyebrow}>{tr('SUMMARY')}</Text>
        <View style={styles.row}><Text style={styles.label}>{`${plan.name} · ${tr('1 month')}`}</Text><Text style={styles.value}>{listed?.price ?? fmt(subtotal)}</Text></View>
        {q?.discountMinor ? <View style={styles.row}><Text style={styles.label}>{tr('Discount')}</Text><Text style={styles.value}>{`− ${fmt(q.discountMinor)}`}</Text></View> : null}
        {q?.taxMinor ? <View style={styles.row}><Text style={styles.label}>{tr('Tax')}</Text><Text style={styles.value}>{fmt(q.taxMinor)}</Text></View> : null}
        <View style={styles.rule} />
        <View style={styles.row}><Text style={styles.total}>{tr('Total today')}</Text><Text style={styles.total}>{lower || trial ? (lower ? tr('No charge now') : money(0, currency)) : shown}</Text></View>
        {trialInfo && !trialInfo.eligible && trialInfo.reason ? <Text style={styles.note}>{trialInfo.reason}</Text> : null}
        {trial ? <Text style={styles.note}>{`${trial.days} ${tr('days free, then')} ${trial.chargeDisplay ?? shown} ${tr('a month')}${trial.firstChargeOn ? ` ${tr('on')} ${trial.firstChargeOn}` : ''}. ${tr('Cancel any time before then and you pay nothing.')}`}</Text> : null}
        {q?.renewsOn ? <Text style={styles.note}>{`${tr('Renews')} ${q.renewsOn}`}</Text> : null}
        {pays && web ? <Text style={styles.note}>{tr('You pay on Stripe’s secure page. Taxes and the payment methods you can use are shown there.')}</Text> : null}
        {lower ? <Text style={styles.note}>{tr('You move to this plan at the end of your current period.')}</Text> : null}
      </View>

      <Problem error={confirm.error ?? store.error} />
      <Button
        label={lower ? tr('CONFIRM CHANGE') : trial ? `${tr('START')} ${trial.days}-${tr('DAY FREE TRIAL')}` : pays ? `${tr('CONFIRM AND PAY')} ${shown}` : tr('CONFIRM')}
        busy={confirm.isPending || quote.isFetching} onPress={() => confirm.mutate()}
      />
      <Button secondary label={tr('BACK TO PLANS')} onPress={() => go('/account/plans')} />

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
