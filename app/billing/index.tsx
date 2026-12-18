/** Your plan, add-ons, receipts and codes. New plans are bought on the Plans screen. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Linking, Platform, Share } from 'react-native';
import { api, type Request } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { Body, Button, Card, Field, go, Heading, Loading, money, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { confirm, day } from '@/shop/api';
import { useSession } from '@/state/session';

interface Sub { planId: string; status: string; currentPeriodEnd?: string | null; cancelAtPeriodEnd: boolean; platform?: string | null; addons: string[] }
interface Addon { addonId: string; name: string; price_minor_units: number; currency: string }
interface Receipt { id: string; platform: string; productId: string; amount_minor_units?: number; currency?: string; verifiedAt: string }

const STORE = Platform.OS === 'ios' ? 'apple' : 'google';
const MANAGE = Platform.OS === 'ios'
  ? 'https://apps.apple.com/account/subscriptions'
  : 'https://play.google.com/store/account/subscriptions?package=com.immerzap.mobile';

function Billing() {
  const userId = useSession().user?.userId;
  const client = useQueryClient();
  const [code, setCode] = useState('');
  const sub = useQuery({ queryKey: ['subscription'], queryFn: () => api<Sub>('/me/subscription') });
  const addons = useQuery({ queryKey: ['addons'], queryFn: () => api<{ items: Addon[] }>('/me/subscription/addons') });
  const receipts = useQuery({ queryKey: ['receipts'], queryFn: () => api<{ items: Receipt[] }>('/me/subscription/receipts') });
  const changed = async () => {
    await client.invalidateQueries({ queryKey: ['subscription'] });
    await refreshAccount().catch(() => undefined);
  };
  const act = useMutation({ mutationFn: ({ path, ...req }: Request & { path: string }) => api(path, req), onSuccess: changed });
  const redeem = useMutation({
    mutationFn: () => api<{ granted: string }>('/me/bundles/redeem', { body: { code: code.trim() } }),
    onSuccess: () => { setCode(''); client.invalidateQueries({ queryKey: ['my-passes'] }); return changed(); },
  });
  const s = sub.data;
  const paid = !!s && s.planId !== 'free';

  return (
    <>
      {sub.isLoading ? <Loading /> : null}
      <Problem error={sub.error ?? addons.error ?? receipts.error ?? act.error} />
      {s ? (
        <Card
          icon="workspace-premium" title={`${s.planId.toUpperCase()} plan`}
          detail={[paid && s.status, paid && s.currentPeriodEnd && `${s.cancelAtPeriodEnd ? 'Ends' : 'Renews'} ${day(s.currentPeriodEnd)}`, paid && s.cancelAtPeriodEnd && 'Cancelled at period end', paid && s.platform && `Billed through ${s.platform}`].filter(Boolean).join(' · ') || null}
        >
          <Button label="SEE PLANS" onPress={() => go('/account/plans')} />
          {paid && s.platform === STORE ? <Button secondary label="CANCEL OR CHANGE IN THE STORE" onPress={() => Linking.openURL(MANAGE)} /> : null}
          {paid && (s.platform === 'apple' || s.platform === 'google') && s.platform !== STORE ? <Muted>{`Change or cancel it in the ${s.platform} store.`}</Muted> : null}
          {paid && s.platform === 'stripe' && s.status === 'active' ? (
            <Button secondary label="PAUSE" busy={act.isPending} onPress={() => confirm('Pause your plan?', 'Plan benefits stop while it is paused.', () => act.mutate({ path: '/me/subscription/pause', method: 'POST' }))} />
          ) : null}
          {paid && s.platform === 'stripe' && !s.cancelAtPeriodEnd ? (
            <Button secondary label="CANCEL PLAN" busy={act.isPending} onPress={() => confirm('Cancel your plan?', 'It stays until the end of the paid period.', () => act.mutate({ path: '/me/subscription/cancel', method: 'POST' }))} />
          ) : null}
        </Card>
      ) : null}
      <Card icon="family-restroom" title="Family" detail="People you share your plan with" onPress={() => go('/billing/family')} />

      <Heading>Add-ons</Heading>
      {addons.data?.items.map(a => (
        <Card key={a.addonId} title={a.name} detail={money(a.price_minor_units, a.currency)}>
          {s?.addons.includes(a.addonId) ? (
            <Button secondary label="REMOVE" busy={act.isPending} onPress={() => confirm(`Remove ${a.name}?`, 'You lose it straight away.', () => act.mutate({ path: `/me/subscription/addons/${encodeURIComponent(a.addonId)}`, method: 'DELETE' }))} />
          ) : <Muted>Not sold in the app yet.</Muted>}
        </Card>
      ))}

      <Heading>Redeem a code</Heading>
      <Field label="Bundle code" value={code} onChangeText={v => { setCode(v); redeem.reset(); }} autoCapitalize="characters" />
      <Problem error={redeem.error} />
      {redeem.data ? <Body>{`Done. Your ${redeem.data.granted} is active.`}</Body> : null}
      <Button secondary label="REDEEM" disabled={!code.trim()} busy={redeem.isPending} onPress={() => redeem.mutate()} />

      <Heading>Receipts</Heading>
      {receipts.data && !receipts.data.items.length ? <Muted>No receipts yet.</Muted> : null}
      {receipts.data?.items.map(r => (
        <Card key={r.id} title={r.productId} detail={[day(r.verifiedAt), r.platform, r.amount_minor_units != null && money(r.amount_minor_units, r.currency)].filter(Boolean).join(' · ')} />
      ))}

      <Heading>Your user ID</Heading>
      <Muted>Friends need this to send you gifts and collectables.</Muted>
      <Button secondary label="SHARE MY ID" disabled={!userId} onPress={() => Share.share({ message: userId! })} />
    </>
  );
}

export default function BillingScreen() {
  return (
    <Screen title="Billing">
      <SignedIn why="Sign in to manage your plan."><Billing /></SignedIn>
    </Screen>
  );
}
