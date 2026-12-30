/** Player momentum: buy and sell shares in players with Play Points while the match is on. The price follows the match. No cash value. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Heading, Loading, Muted, Problem, requireSignIn } from '@/components/ui';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Player {
  playerId: string; name: string; role?: string; side?: string; price: number; change: number; changePercent: number;
  tradable: boolean; status?: string; closedReason?: string | null; yourShares: number; milestone?: { key: string; bonusPerShare: number } | null;
}
interface Market {
  matchId: string; status?: string; tradingOpen: boolean; supported: boolean; players: Player[]; feePercent?: number; notice?: string;
  limits?: { maxTradeShares: number; maxSharesPerPlayer: number; maxPointsPerMatch: number };
}
interface Position { playerId: string; name?: string; shares: number; invested: number; value: number | null; pnl: number; status?: string }

const key = (id: string) => ['momentum', id];

function Row({ p, matchId, open }: { p: Player; matchId: string; open: boolean }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const trade = useMutation({
    mutationFn: (side: 'buy' | 'sell') => api(`/momentum/matches/${enc(matchId)}/${side}`, { body: { playerId: p.playerId, shares: 1, idempotencyKey: `${side}${p.playerId}${Date.now()}`.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64).padEnd(8, '0') } }),
    onSuccess: () => { client.invalidateQueries({ queryKey: key(matchId) }); client.invalidateQueries({ queryKey: ['points'] }); client.invalidateQueries({ queryKey: ['momentum', 'positions'] }); },
  });
  const up = p.change >= 0;
  const can = open && p.tradable;
  return (
    <Card title={p.name} detail={[p.role, p.yourShares ? `${tr('You hold')} ${p.yourShares}` : null, !p.tradable && p.closedReason ? p.closedReason : null].filter(Boolean).join(' · ') || undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.s }}>
        <Text style={{ color: colors.text, fontSize: sizes.xl, fontWeight: '800' }}>{p.price}</Text>
        <Text style={{ color: colors.textMuted, fontSize: sizes.xs }}>{tr('points a share')}</Text>
        <Text style={{ color: up ? colors.win : colors.live, fontWeight: '800', fontSize: sizes.s }}>{`${up ? '▲' : '▼'} ${Math.abs(p.changePercent)}%`}</Text>
      </View>
      {p.milestone ? <Muted>{`${tr('Milestone bonus per share')}: ${p.milestone.bonusPerShare}`}</Muted> : null}
      <View style={{ flexDirection: 'row', gap: spacing.s }}>
        <View style={{ flex: 1 }}><Button label={tr('BUY 1')} disabled={!can} busy={trade.isPending && trade.variables === 'buy'} onPress={() => { if (requireSignIn(signedIn)) trade.mutate('buy'); }} /></View>
        <View style={{ flex: 1 }}><Button secondary label={tr('SELL 1')} disabled={!can || !p.yourShares} busy={trade.isPending && trade.variables === 'sell'} onPress={() => trade.mutate('sell')} /></View>
      </View>
      <Problem error={trade.error} />
    </Card>
  );
}

export function MomentumMarket({ matchId }: { matchId: string }) {
  const { signedIn } = useSession();
  const q = useQuery({ queryKey: [...key(matchId), signedIn], queryFn: () => api<Market>(`/momentum/matches/${enc(matchId)}/market`), refetchInterval: 10_000, retry: false });
  const mine = useQuery({ queryKey: ['momentum', 'positions', matchId], enabled: signedIn, retry: false, queryFn: () => api<{ items: Position[]; totals: { invested: number; pnl: number } }>(`/momentum/positions?matchId=${enc(matchId)}`) });
  if (q.isLoading) return <Loading />;
  if (!q.data) return <Problem error={q.error} />;
  const m = q.data;
  if (!m.supported) return <Muted>{tr('Player momentum is for cricket and football matches.')}</Muted>;
  return (
    <View style={{ gap: spacing.s }}>
      <Muted>{m.notice ?? tr('Play Points have no cash value.')}</Muted>
      {!m.tradingOpen ? <Muted>{tr('Trading is open only while the match is live. Prices start when it begins.')}</Muted> : m.feePercent ? <Muted>{`${tr('A small fee of')} ${m.feePercent}% ${tr('is taken on each trade.')}`}</Muted> : null}
      {mine.data?.items.length ? (
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.md, borderColor: colors.border, borderWidth: 1, padding: spacing.m }}>
          <Text style={{ color: colors.text, fontWeight: '800' }}>{`${tr('Your shares')}: ${tr('invested')} ${mine.data.totals.invested} · ${tr('profit or loss')} ${mine.data.totals.pnl >= 0 ? '+' : ''}${mine.data.totals.pnl}`}</Text>
        </View>
      ) : null}
      {m.players.map(p => <Row key={p.playerId} p={p} matchId={matchId} open={m.tradingOpen} />)}
    </View>
  );
}

/** The block on a live match's Predict tab. */
export function MatchMomentum({ matchId, live }: { matchId: string; live: boolean }) {
  if (!live) return null;
  return (
    <View style={{ gap: spacing.s }}>
      <Heading>{tr('Player momentum')}</Heading>
      <MomentumMarket matchId={matchId} />
    </View>
  );
}
