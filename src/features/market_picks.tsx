/** Market picks: home, draw or away on football, basketball and esports matches. Points only, no cash value. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Body, Button, Card, Empty, go, Heading, Loading, Muted, Problem, Windowed } from '@/components/ui';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Offer { eventId: string; sport?: string; league?: string; home: string; away: string; startsAt?: string; stakePoints?: number; priced?: boolean; note?: string; choices: { side: string; label: string; rewardPoints: number }[]; yourPick?: { side: string; status: string } | null }
interface Mine { pickId: string; eventId: string; home: string; away: string; startsAt?: string; side: string; label?: string; rewardPoints?: number; stakePoints?: number; status?: string; result?: string; outcome?: string | null }

const when = (s?: string) => (s ? new Date(s).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' }) : '');
const RESULT: Record<string, string> = { pending: 'Waiting for the result', correct: 'Correct', missed: 'Missed', void: 'Void' };

export default function MarketPicks(_: FeatureProps) {
  const client = useQueryClient();
  const offers = useQuery({ queryKey: ['market-picks'], queryFn: () => api<{ items: Offer[]; stakePoints?: number }>('/market-picks') });
  const mine = useQuery({ queryKey: ['market-picks', 'mine'], queryFn: () => api<{ items: Mine[] }>('/market-picks/mine') });
  const pick = useMutation({
    mutationFn: (v: { eventId: string; side: string }) => api('/market-picks', { body: v }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['market-picks'] }); client.invalidateQueries({ queryKey: ['points'] }); },
  });
  const stake = offers.data?.stakePoints;
  const open = offers.data?.items ?? [];
  return (
    <>
      <Body>{tr('Pick the winner of football, basketball and esports matches before they start. A correct pick earns Points; a missed one costs the stake. Points are free and have no cash value.')}</Body>
      {stake ? <Muted>{`${tr('Each pick costs')} ${stake} ${tr('points')}.`}</Muted> : null}
      <Problem error={offers.error ?? mine.error ?? pick.error} />
      {offers.isLoading ? <Loading /> : null}
      {offers.data && !open.length ? <Empty>{tr('No matches to pick right now. New ones appear as fixtures are listed.')}</Empty> : null}
      <Windowed items={open} noun="matches" render={o => (
        <View key={o.eventId} style={styles.card}>
          <Text style={styles.small}>{[o.league ?? o.sport, when(o.startsAt)].filter(Boolean).join(' · ')}</Text>
          <Text style={styles.t}>{`${o.home} v ${o.away}`}</Text>
          <View style={styles.chips}>
            {o.choices.map(c => {
              const on = o.yourPick?.side === c.side;
              return (
                <Pressable key={c.side} accessibilityRole="button" accessibilityState={{ selected: on }} disabled={!!o.yourPick || pick.isPending}
                  style={[styles.chip, on && styles.on]} onPress={() => pick.mutate({ eventId: o.eventId, side: c.side })}>
                  <Text style={styles.t}>{c.label}</Text>
                  <Text style={styles.small}>{`+${c.rewardPoints} ${tr('pts')}`}</Text>
                </Pressable>
              );
            })}
          </View>
          {o.yourPick ? <Muted>{`\u2713 ${tr('Your pick is in')} · ${tr(RESULT[o.yourPick.status === 'open' ? 'pending' : o.yourPick.status] ?? o.yourPick.status)}`}</Muted> : <Muted>{tr('Tap a side to pick.')}</Muted>}
        </View>
      )} />
      <Heading>{tr('My picks')}</Heading>
      {mine.data && !mine.data.items.length ? <Muted>{tr('You have not picked yet. Your picks and results show here.')}</Muted> : null}
      <Windowed items={mine.data?.items ?? []} noun="picks" render={m => (
        <Card key={m.pickId} title={`${m.home} v ${m.away}`}
          detail={[m.label ?? m.side, tr(RESULT[m.result ?? 'pending'] ?? m.result ?? ''), m.outcome, when(m.startsAt)].filter(Boolean).join(' · ')} />
      )} />
      <Button secondary label={tr('EARN MORE POINTS')} onPress={() => go('/points')} />
    </>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  t: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  chip: { flexGrow: 1, minHeight: 52, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', padding: spacing.s },
  on: { borderColor: colors.predict, backgroundColor: colors.surfaceHi },
});
