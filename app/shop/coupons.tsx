/** Coupon drops: the open ones listed, or claimed from a link (`?drop=<id>`), a typed code or a pasted link. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Field, go, Heading, Loading, Muted, Problem, Screen, SignedIn, Windowed } from '@/components/ui';
import { confirm, day } from '@/shop/api';
import { tr } from '@/i18n/tr';

/** The drop's id, typed as it is or inside a link. */
const dropId = (text: string) => /[?&]drop=([^&\s]+)/.exec(text)?.[1] ?? text.trim();

interface Drop { dropId: string; title: string; sponsorName?: string; endsAt?: string; description?: string }

interface Coupon { id: string; label: string; description?: string; code: string; expiresAt?: string; redeemed: boolean }

function Coupons() {
  const { drop } = useLocalSearchParams<{ drop?: string }>();
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ['coupons'] });
  const list = useQuery({ queryKey: ['coupons'], queryFn: () => api<{ coupons: Coupon[] }>('/me/coupons') });
  const drops = useQuery({ queryKey: ['drops'], queryFn: () => api<{ items: Drop[] }>('/xr/drops') });
  const [typed, setTyped] = useState('');
  const claim = useMutation({
    mutationFn: (id: string) => api(`/xr/drops/${encodeURIComponent(id)}/claim`, { method: 'POST' }),
    onSuccess: () => { setTyped(''); return refresh(); },
  });
  const redeem = useMutation({
    mutationFn: (id: string) => api<{ ok: boolean; productId?: string; url?: string }>(`/me/coupons/${encodeURIComponent(id)}/redeem`, { method: 'POST' }),
    onSuccess: r => {
      refresh();
      if (r.productId) go(`/shop/${encodeURIComponent(r.productId)}`);
      else if (r.url?.startsWith('https://')) WebBrowser.openBrowserAsync(r.url).catch(() => undefined);
    },
  });

  return (
    <>
      {drop && claim.variables !== drop ? <Button label={tr('CLAIM THIS DROP')} busy={claim.isPending} onPress={() => claim.mutate(drop)} /> : null}
      <Field label={tr('Drop code or link')} value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} />
      <Button secondary label={tr('CLAIM A DROP')} busy={claim.isPending} disabled={!typed.trim()} onPress={() => claim.mutate(dropId(typed))} />
      {claim.isSuccess ? <Muted>{tr('Coupon added.')}</Muted> : null}
      {drops.data?.items.length ? <Heading>{tr('Open now')}</Heading> : null}
      <Windowed gap={12} items={drops.data?.items ?? []} noun="drops" render={d => (
        <Card key={d.dropId} icon="redeem" title={d.title} detail={[d.sponsorName, d.description, d.endsAt && `Until ${day(d.endsAt)}`].filter(Boolean).join('\n')}>
          <Button secondary label={tr('CLAIM')} busy={claim.isPending && claim.variables === d.dropId} onPress={() => claim.mutate(d.dropId)} />
        </Card>
      )} />
      {drops.data?.items.length ? <Heading>{tr('Your coupons')}</Heading> : null}
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error ?? claim.error ?? redeem.error} />
      {list.data && !list.data.coupons.length ? <Muted>{tr('No coupons yet.')}</Muted> : null}
      <Windowed gap={12} items={list.data?.coupons ?? []} noun="coupons" render={c => {
        const expired = !!c.expiresAt && Date.parse(c.expiresAt) < Date.now();
        return (
          <Card key={c.id} icon="local-offer" title={c.label} detail={[c.description, `Code ${c.code}`, c.redeemed ? 'Used' : expired ? 'Expired' : c.expiresAt && `Until ${day(c.expiresAt)}`].filter(Boolean).join('\n')}>
            {!c.redeemed && !expired ? (
              <Button secondary label={tr('USE COUPON')} busy={redeem.isPending} onPress={() => confirm('Use this coupon?', 'It can only be used once.', () => redeem.mutate(c.id))} />
            ) : null}
          </Card>
        );
      }} />
    </>
  );
}

export default function CouponsScreen() {
  return (
    <Screen title={tr('Coupons')}>
      <SignedIn why={tr('Sign in to see your coupons.')}><Coupons /></SignedIn>
    </Screen>
  );
}
