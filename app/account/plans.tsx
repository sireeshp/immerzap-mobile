import { useQuery } from '@tanstack/react-query';
import { convertOffer } from '@/offers/api';
import { useState } from 'react';
import { Linking, Platform } from 'react-native';
import { useFeatures } from '@/api/client';
import { PlanCompare, type Comparison } from '@/components/PlanCompare';
import { api } from '@/api/http';
import { Body, Button, Card, go, Loading, money, Muted, Problem, requireSignIn, Screen, useLeaveIfDisabled } from '@/components/ui';
import { buyPlan, loadStorePlans, recoverPurchases } from '@/purchases/store';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

interface Tier { planId: string; name: string; price_minor_units: number; currency: string; features: string[]; monthlyCredits?: number; imageUrl?: string | null }

const MANAGE = Platform.OS === 'ios'
  ? 'https://apps.apple.com/account/subscriptions'
  : 'https://play.google.com/store/account/subscriptions?package=com.immerzap.mobile';

export default function PlansScreen() {
  const { signedIn, tier } = useSession();
  const features = useFeatures();
  const tiers = useQuery({ queryKey: ['tiers'], queryFn: () => api<{ tiers: Tier[]; comparison?: Comparison[] }>('/subscriptions/tiers') });
  const store = useQuery({ queryKey: ['store-plans'], queryFn: loadStorePlans, enabled: signedIn && features.purchase_store_iap === true, retry: false });
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<unknown>();
  useLeaveIfDisabled(tiers.error, store.error);

  async function run(id: string, work: () => Promise<string | void>) {
    setBusy(id);
    setError(undefined);
    setMessage('');
    try { setMessage((await work()) || ''); convertOffer(); } catch (e) { setError(e); } finally { setBusy(''); }
  }

  return (
    <Screen title={tr('Plans')}>
      {!signedIn ? (
        <>
          <Muted>{tr('Sign in to subscribe.')}</Muted>
          <Button label={tr('SIGN IN')} onPress={() => requireSignIn(false)} />
        </>
      ) : null}
      {tiers.isLoading || store.isLoading ? <Loading /> : null}
      <Problem error={tiers.error ?? store.error ?? error} />
      {signedIn ? <Button secondary label={tr('BILLING, RECEIPTS AND FAMILY')} onPress={() => go('/billing')} /> : null}
      {message ? <Body>{message}</Body> : null}
      {tiers.data?.tiers.length ? <PlanCompare tiers={tiers.data.tiers} current={tier} rows={tiers.data.comparison} /> : null}
      {tiers.data?.tiers.map(t => {
        const listed = store.data?.find(p => p.productId === t.planId);
        const current = t.planId === tier;
        return (
          <Card
            key={t.planId}
            image={t.imageUrl}
            title={`${t.name}${current ? ' (your plan)' : ''}`}
            detail={`${listed?.price ?? (t.price_minor_units ? money(t.price_minor_units, t.currency) : 'Free')}${t.price_minor_units ? ' / month' : ''}\n${t.features.join(' · ')}`}
          >
            {listed && !current ? (
              <Button
                label={tr('SUBSCRIBE')} busy={busy === t.planId} disabled={!!busy}
                onPress={() => run(t.planId, () => buyPlan(listed))}
              />
            ) : null}
          </Card>
        );
      })}
      {store.data && !store.data.length ? <Muted>{tr('Subscriptions are not available in this store yet.')}</Muted> : null}
      {signedIn && features.purchase_store_iap ? (
        <>
          <Button
            secondary label={tr('RESTORE PURCHASES')} busy={busy === 'restore'} disabled={!!busy}
            onPress={() => run('restore', async () => ((await recoverPurchases(true)) ? 'Purchases restored.' : 'Nothing to restore.'))}
          />
          <Button secondary label={tr('MANAGE SUBSCRIPTION')} onPress={() => Linking.openURL(MANAGE)} />
        </>
      ) : null}
    </Screen>
  );
}
