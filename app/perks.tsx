/** Spend Play Points: perks (a VIP trial, a discount), partner offers with codes, and what you already unlocked. Points have no cash value. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '@/api/http';
import { apiBase } from '@/api/config';
import { Button, Card, Empty, go, Heading, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { colors, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Perk { perkId: string; kind: 'redeem' | 'route'; name: string; costPoints: number; available: boolean; reason?: string | null; description?: string; detail?: string }
interface Offer {
  offerId: string; brand: string; title: string; description?: string; discountText?: string; costPoints: number; terms?: string; endsAt?: string | null;
  unlocked: boolean; available: boolean; reason?: string | null; category?: string;
}
interface Unlocked { offerId: string; brand: string; title: string; discountText?: string; code?: string; link?: string; terms?: string; codeExpiresAt?: string | null; pointsOnHold?: number; shieldsOnHold?: number; itemOnHold?: { label?: string } | null; holdNote?: string; compliance?: { promoter?: string } }

/** Where a perk that is not bought here is used. */
const ROUTE_PERKS: Record<string, { to: string; label: string }> = {
  watch_along_stage: { to: '/live/now', label: 'FIND A LIVE STREAM' },
  merch_design: { to: '/shop/design', label: 'DESIGN MERCH' },
};

function CopyCode({ code }: { code: string }) {
  const [done, setDone] = useState(false);
  return <Button secondary label={done ? `\u2713 ${tr('COPIED')}` : `${tr('COPY CODE')} ${code}`} onPress={async () => { await Clipboard.setStringAsync(code); setDone(true); setTimeout(() => setDone(false), 2000); }} />;
}

function Got({ u }: { u: Unlocked }) {
  return (
    <Card title={`${u.brand} · ${u.title}`} detail={u.discountText}>
      {u.code ? <CopyCode code={u.code} /> : null}
      {u.link ? <Button label={tr('OPEN OFFER')} onPress={() => { WebBrowser.openBrowserAsync(u.link!.startsWith('/') ? `${apiBase()}${u.link}` : u.link!).catch(() => undefined); }} /> : null}
      {u.code && u.codeExpiresAt ? <Muted>{`${tr('Code valid until')} ${new Date(u.codeExpiresAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`}</Muted> : null}
      {(u.pointsOnHold || u.shieldsOnHold || u.itemOnHold) ? <Muted>{`${[u.pointsOnHold ? `${u.pointsOnHold.toLocaleString()} ${tr('Points')}` : '', u.shieldsOnHold ? `${u.shieldsOnHold} ${tr('shields')}` : '', u.itemOnHold?.label ?? ''].filter(Boolean).join(' + ')} ${tr('on hold')}${u.holdNote ? `. ${u.holdNote}` : ''}`}</Muted> : null}
      {u.terms ? <Muted>{u.terms}</Muted> : null}
      {u.compliance?.promoter ? <Muted>{u.compliance.promoter}</Muted> : null}
    </Card>
  );
}

function Screen2() {
  const client = useQueryClient();
  const perks = useQuery({ queryKey: ['perks'], queryFn: () => api<{ pointsBalance: number; items: Perk[] }>('/perks'), retry: false });
  const partner = useQuery({ queryKey: ['partner-perks'], queryFn: () => api<{ enabled?: boolean; pointsBalance?: number; label?: string; disclosure?: string; notice?: string; compliance?: { promoter?: string }; items: Offer[] }>('/partner-perks'), retry: false });
  const mine = useQuery({ queryKey: ['partner-perks', 'mine'], queryFn: () => api<{ pointsOnHold?: number; items: Unlocked[] }>('/partner-perks/mine'), retry: false });
  const [got, setGot] = useState<Unlocked>();
  const after = () => { client.invalidateQueries({ queryKey: ['perks'] }); client.invalidateQueries({ queryKey: ['partner-perks'] }); client.invalidateQueries({ queryKey: ['points'] }); };
  const redeem = useMutation({ mutationFn: (id: string) => api(`/perks/${encodeURIComponent(id)}/redeem`, { body: { idempotencyKey: `${id}-${Date.now()}` } }), onSuccess: after });
  const unlock = useMutation({ mutationFn: (id: string) => api<Unlocked>(`/partner-perks/${encodeURIComponent(id)}/unlock`, { body: { idempotencyKey: `${id}-${Date.now()}` } }), onSuccess: r => { setGot(r); after(); } });

  const balance = perks.data?.pointsBalance ?? partner.data?.pointsBalance;
  const unlockedIds = new Set((mine.data?.items ?? []).map(i => i.offerId));
  const offers = (partner.data?.items ?? []);
  return (
    <>
      <View style={{ gap: 2 }}>
        <Text style={{ color: colors.textDim, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 1 }}>{tr('YOUR POINTS').toUpperCase()}</Text>
        <Text style={{ color: colors.text, fontSize: sizes.xl, fontWeight: '800' }}>{balance != null ? balance.toLocaleString() : '…'}</Text>
        <Muted>{tr('Play Points have no cash value. Earn them by playing; spend them here.')}</Muted>
        {mine.data?.pointsOnHold ? <Muted>{`${mine.data.pointsOnHold.toLocaleString()} ${tr('Points on hold')}`}</Muted> : null}
      </View>
      <Button secondary label={tr('EARN MORE POINTS')} onPress={() => go('/points')} />
      <Problem error={perks.error ?? redeem.error ?? unlock.error} />

      {got ? <><Heading>{tr('Unlocked')}</Heading><Got u={got} /></> : null}

      <Heading>{tr('Spend on VIP and discounts')}</Heading>
      {perks.isLoading ? <Loading /> : null}
      {(perks.data?.items ?? []).map(p => {
        const route = p.kind === 'route' ? ROUTE_PERKS[p.perkId] : undefined;
        const cost = p.costPoints > 0 ? `${p.costPoints.toLocaleString()} ${tr('points')}` : undefined;
        const short = balance != null && p.costPoints > balance;
        return (
          <Card key={p.perkId} title={p.name} detail={[cost, p.available ? undefined : p.reason].filter(Boolean).join(' · ') || undefined}>
            {p.description || p.detail ? <Muted>{p.description ?? p.detail}</Muted> : null}
            {p.kind === 'redeem' ? (
              <Button label={short ? `${tr('NEED')} ${(p.costPoints - (balance ?? 0)).toLocaleString()} ${tr('MORE POINTS')}` : tr('GET IT')} busy={redeem.isPending && redeem.variables === p.perkId}
                disabled={!p.available || short} onPress={() => redeem.mutate(p.perkId)} />
            ) : route ? <Button secondary label={tr(route.label)} onPress={() => go(route.to)} disabled={!p.available && !!p.reason && p.costPoints === 0} /> : null}
            {redeem.isSuccess && redeem.variables === p.perkId ? <Muted>{p.perkId === 'discount' ? tr('Done. 50% off is waiting for your next card payment.') : tr('Done. It is on your account now.')}</Muted> : null}
          </Card>
        );
      })}

      <Heading>{partner.data?.label ?? tr('Partner offers')}</Heading>
      <Muted>{partner.data?.disclosure ?? tr('Points unlock a partner promotion. You pay the merchant. No cash value.')}</Muted>
      {partner.data?.compliance?.promoter ? <Muted>{partner.data.compliance.promoter}</Muted> : null}
      {partner.isLoading ? <Loading /> : null}
      {partner.data && !offers.length ? <Empty>{tr('No partner offers in your country right now. New ones are added often.')}</Empty> : null}
      {offers.map(o => (
        <Card key={o.offerId} title={`${o.brand} · ${o.title}`} detail={[o.discountText, o.costPoints ? `${o.costPoints.toLocaleString()} ${tr('points')}` : tr('Free'), o.available ? undefined : o.reason].filter(Boolean).join(' · ')}>
          {o.description ? <Muted>{o.description}</Muted> : null}
          {o.terms ? <Muted>{o.terms}</Muted> : null}
          {o.unlocked || unlockedIds.has(o.offerId) ? <Muted>{tr('Unlocked. Find your code under "Your unlocked offers" below.')}</Muted> : (
            <Button label={tr('UNLOCK')} busy={unlock.isPending && unlock.variables === o.offerId} disabled={!o.available || (balance != null && o.costPoints > balance)} onPress={() => unlock.mutate(o.offerId)} />
          )}
        </Card>
      ))}

      {(mine.data?.items ?? []).length ? (
        <>
          <Heading>{tr('Your unlocked offers')}</Heading>
          {(mine.data?.items ?? []).map(u => <Got key={u.offerId} u={u} />)}
        </>
      ) : null}

      <Heading>{tr('Shields, streaks and badges')}</Heading>
      <Muted>{tr('Streak shields and badges are bought with a card or Credits from the store, not with Points.')}</Muted>
      <Button secondary label={tr('OPEN THE STORE')} onPress={() => go('/account/plans')} />
    </>
  );
}

export default function PerksScreen() {
  return (
    <Screen title={tr('Spend points')}>
      <SignedIn why={tr('Sign in to spend your points.')}><Screen2 /></SignedIn>
    </Screen>
  );
}
