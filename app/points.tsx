/** Play points: your balance, the daily bonus, packs to buy, and what came and went. They have no cash value. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { useEffect } from 'react';
import { useDigitalCheckout } from '@/api/access';
import { api } from '@/api/http';
import { Button, Card, Heading, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Windowed } from '@/components/ui';
import { openPayment } from '@/shop/api';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

interface Pack { packId: string; name: string; label: string; totalPoints: number; bonusPoints: number; priceMinor: number; currency: string; imageUrl?: string }
interface Points {
  points: number; notice: string; packs: Pack[]; canBuy: boolean; canBuyReason?: string | null;
  daily: { available: boolean; streak: number; nextPoints: number };
  earnedToday?: number; earnCapToday?: number;
  firstBuyBonus?: boolean; createGamePoints?: number;
  offer?: { packId: string; reason: string; firstBuyDouble?: boolean } | null;
}
interface Row { points: number; reason: string; note?: string; at: string }

const REASON: Record<string, string> = { game: 'Game', daily: 'Daily bonus', purchase: 'Bought', creator: 'Your game was played' };
const price = (p: Pack) => `${(p.priceMinor / 100).toFixed(2)} ${p.currency}`;

export default function PointsScreen() {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const paid = useDigitalCheckout();
  const points = useQuery({ queryKey: ['points'], queryFn: () => api<Points>('/points'), enabled: signedIn });
  const history = useQuery({ queryKey: ['points-history'], queryFn: () => api<{ items: Row[] }>('/points/history'), enabled: signedIn });
  const reload = () => client.invalidateQueries({ predicate: q => String(q.queryKey[0]).startsWith('points') });
  const daily = useMutation({
    mutationFn: () => api<{ points: number; streak: number; collectables?: { name?: string; title?: string }[] }>('/points/daily', { method: 'POST' }),
    onSuccess: reload,
  });
  const buy = useMutation({
    mutationFn: async (packId: string) => {
      const res = await api<{ checkoutUrl?: string }>(`/points/packs/${encodeURIComponent(packId)}/purchase`, { body: { hosted: true } });
      await openPayment(res.checkoutUrl);
    },
  });
  // The payment page is outside the app: points arrive when it settles, so look again on the way back.
  useEffect(() => {
    const back = AppState.addEventListener('change', s => { if (s === 'active') reload(); });
    return () => back.remove();
  }, []);
  useLeaveIfDisabled(points.error);
  const d = points.data;
  const won = daily.data?.collectables?.map(c => c.title ?? c.name).filter(Boolean);

  return (
    <Screen
      title={tr('Play points')}
      list={{
        data: signedIn ? history.data?.items ?? [] : [],
        key: (r, i) => `${r.at}-${i}`,
        render: r => (
          <Card title={`${r.points > 0 ? '+' : ''}${r.points} · ${REASON[r.reason] ?? r.reason}`} detail={[r.note, new Date(r.at).toLocaleDateString()].filter(Boolean).join(' · ')} />
        ),
      }}
    >
      <SignedIn why={tr('Sign in to see your play points.')}>
        {points.isLoading ? <Loading /> : null}
        <Problem error={points.error ?? daily.error ?? buy.error} />
        {d ? (
          <>
            <Card title={`${d.points.toLocaleString()} points`} detail={d.notice}>
              {d.earnCapToday ? <Muted>{`Earned from games today: ${d.earnedToday ?? 0} of ${d.earnCapToday}`}</Muted> : null}
            </Card>
            <Card title={tr('Daily bonus')} detail={d.daily.available ? `Claim ${d.daily.nextPoints} points. Streak: ${d.daily.streak} days.` : `Come back tomorrow. Streak: ${d.daily.streak} days.`}>
              <Button label={d.daily.available ? `CLAIM ${d.daily.nextPoints} POINTS` : 'CLAIMED TODAY'} disabled={!d.daily.available} busy={daily.isPending} onPress={() => daily.mutate()} />
              {daily.isSuccess ? <Muted>{`You got ${daily.data.points} points.${won?.length ? ` You earned: ${won.join(', ')}.` : ''}`}</Muted> : null}
            </Card>
            {d.offer ? <Card title={d.offer.reason} detail={d.offer.firstBuyDouble ? 'Your first pack gives you the points again.' : undefined} /> : d.firstBuyBonus ? <Muted>{tr('Your first pack gives you the points again.')}</Muted> : null}
            <Heading>{tr('Get more points')}</Heading>
            <Muted>{d.notice}</Muted>
            {!paid ? <Muted>{tr('Points are not sold in the app. You earn them by playing.')}</Muted> : !d.canBuy ? <Muted>{d.canBuyReason || 'Points cannot be bought on this account.'}</Muted> : null}
            <Windowed gap={12} items={d.packs} noun="packs" render={p => (
              <Card key={p.packId} image={p.imageUrl} title={`${p.name} · ${p.label}`} detail={p.bonusPoints ? `Includes ${p.bonusPoints.toLocaleString()} bonus points` : undefined}>
                {paid && d.canBuy ? <Button label={`BUY · ${price(p)}`} busy={buy.isPending && buy.variables === p.packId} onPress={() => buy.mutate(p.packId)} /> : null}
              </Card>
            )} />
          </>
        ) : null}
        <Heading>{tr('History')}</Heading>
        {history.data?.items.length === 0 ? <Muted>{tr('Nothing yet. Play a game to earn points.')}</Muted> : null}
      </SignedIn>
    </Screen>
  );
}
