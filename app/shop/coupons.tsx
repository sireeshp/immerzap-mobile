/** Coupons claimed from drops. `?drop=<id>` claims a new one. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { api } from '@/api/http';
import { Button, Card, go, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { confirm, day } from '@/shop/api';

interface Coupon { id: string; label: string; description?: string; code: string; expiresAt?: string; redeemed: boolean }

function Coupons() {
  const { drop } = useLocalSearchParams<{ drop?: string }>();
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ['coupons'] });
  const list = useQuery({ queryKey: ['coupons'], queryFn: () => api<{ coupons: Coupon[] }>('/me/coupons') });
  const claim = useMutation({ mutationFn: () => api(`/xr/drops/${encodeURIComponent(drop!)}/claim`, { method: 'POST' }), onSuccess: refresh });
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
      {drop && !claim.isSuccess ? <Button label="CLAIM THIS DROP" busy={claim.isPending} onPress={() => claim.mutate()} /> : null}
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error ?? claim.error ?? redeem.error} />
      {list.data && !list.data.coupons.length ? <Muted>No coupons yet.</Muted> : null}
      {list.data?.coupons.map(c => {
        const expired = !!c.expiresAt && Date.parse(c.expiresAt) < Date.now();
        return (
          <Card key={c.id} icon="local-offer" title={c.label} detail={[c.description, `Code ${c.code}`, c.redeemed ? 'Used' : expired ? 'Expired' : c.expiresAt && `Until ${day(c.expiresAt)}`].filter(Boolean).join('\n')}>
            {!c.redeemed && !expired ? (
              <Button secondary label="USE COUPON" busy={redeem.isPending} onPress={() => confirm('Use this coupon?', 'It can only be used once.', () => redeem.mutate(c.id))} />
            ) : null}
          </Card>
        );
      })}
    </>
  );
}

export default function CouponsScreen() {
  return (
    <Screen title="Coupons">
      <SignedIn why="Sign in to see your coupons."><Coupons /></SignedIn>
    </Screen>
  );
}
