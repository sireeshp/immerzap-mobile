/** Player momentum: your shares, and the live matches where you can trade. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Card, Empty, go, Heading, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';
import type { ContentItem } from '@/types/content';

interface Position { playerId: string; name?: string; matchId: string; shares: number; invested: number; value: number | null; pnl: number; status?: string }

function Body() {
  const pos = useQuery({ queryKey: ['momentum', 'positions'], queryFn: () => api<{ items: Position[]; totals: { invested: number; pnl: number }; notice?: string }>('/momentum/positions'), retry: false });
  const matches = useQuery({ queryKey: ['matches', 'momentum'], queryFn: () => api<{ items?: ContentItem[] }>('/sports/matches'), refetchInterval: 60_000 });
  const live = (matches.data?.items ?? []).filter(i => i.contentType === 'betting.event' && i.info?.betting?.matchId && (i.info.isLive === true || i.info.betting.status === 'live'));
  return (
    <>
      <Muted>{tr('Buy and sell player shares with Play Points while the match is on. The price follows the match. No cash value.')}</Muted>
      <Heading>{tr('Trade on a live match')}</Heading>
      {matches.isLoading ? <Loading /> : null}
      {matches.data && !live.length ? <Empty>{tr('No live matches right now. Trading opens when a match starts.')}</Empty> : null}
      {live.map(m => <Card key={m.contentId} title={m.info?.title ?? 'Match'} detail={m.info?.subtitle} onPress={() => go(`/momentum/${enc(m.info!.betting!.matchId!)}`)} />)}
      <Heading>{tr('Your shares')}</Heading>
      {pos.isLoading ? <Loading /> : null}
      <Problem error={pos.error} />
      {pos.data && !pos.data.items.length ? <Empty>{tr('You hold no shares yet.')}</Empty> : null}
      {(pos.data?.items ?? []).map(p => (
        <Card key={`${p.matchId}-${p.playerId}`} title={p.name ?? p.playerId} detail={`${p.shares} ${tr('shares')} · ${tr('invested')} ${p.invested}${p.value != null ? ` · ${tr('worth')} ${p.value}` : ''} · ${p.pnl >= 0 ? '+' : ''}${p.pnl}${p.status && p.status !== 'open' ? ` · ${p.status}` : ''}`} onPress={() => go(`/momentum/${enc(p.matchId)}`)} />
      ))}
    </>
  );
}

export default function MomentumScreen() {
  return <Screen title={tr('Player momentum')}><SignedIn why={tr('Sign in to trade player shares with Play Points.')}><Body /></SignedIn></Screen>;
}
