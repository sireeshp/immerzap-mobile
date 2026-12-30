/** Esports Predict markets: call the series winner, the exact score, the number of maps and the next map. Free to play with Play Points. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Chip, Heading, Loading, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import { NeedMatch } from './_shared';
import type { FeatureProps } from './registry';

interface Event {
  eventId: string; name: string; kind?: string; suspended: boolean; rewardPoints: number; lock: string; stakePoints?: number;
  yourPick?: { selectionId: string; label: string; result?: string | null } | null;
  picks: { selectionId: string; label: string; rewardPoints?: number }[];
}
interface Options { matchId: string; status: string; home: string; away: string; score?: { home: number; away: number } | null; clock?: string | null; events: Event[] }

/** The market kinds the server prices for a best-of series (predictions.py `_GROUPS`). */
const KINDS = ['winner', 'series_score', 'total_maps', 'map_winner', 'handicap', 'map_length'];
const RESULT: Record<string, string> = { correct: 'Right', missed: 'Missed', pending: 'Locked in', void: 'Void' };

function Market({ e, matchId }: { e: Event; matchId: string }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const [sel, setSel] = useState<string>();
  const lock = useMutation({
    mutationFn: () => api('/predictions', { body: { selectionId: sel, shareWith: [], shareCircles: [], useShield: false } }),
    onSuccess: () => { setSel(undefined); client.invalidateQueries({ queryKey: ['esports-markets', matchId] }); client.invalidateQueries({ queryKey: ['predictions'] }); },
  });
  const mine = e.yourPick;
  const settled = !!mine && mine.result !== 'pending';
  const open = !e.suspended && !settled;
  return (
    <Card title={e.name} detail={e.suspended ? tr('Closed for now') : `${tr('Locks')} ${e.lock} · +${e.rewardPoints} ${tr('Play Points if right')}`}>
      {mine ? <Muted>{`${tr('Your pick')}: ${mine.label} · ${tr(RESULT[mine.result ?? 'pending'] ?? 'Locked in')}`}</Muted> : null}
      {open ? (
        <>
          <Wrap>{e.picks.map(p => <Chip key={p.selectionId} label={p.label} on={(sel ?? mine?.selectionId) === p.selectionId} onPress={() => setSel(p.selectionId)} />)}</Wrap>
          <Button label={mine ? tr('CHANGE MY PICK') : tr('LOCK MY PICK')} disabled={!sel || sel === mine?.selectionId} busy={lock.isPending} onPress={() => { if (requireSignIn(signedIn)) lock.mutate(); }} />
          <Problem error={lock.error} />
        </>
      ) : null}
    </Card>
  );
}

export default function EsportsMarkets({ matchId }: FeatureProps) {
  const q = useQuery({ queryKey: ['esports-markets', matchId], enabled: !!matchId, retry: false, refetchInterval: 15_000, queryFn: () => api<Options>(`/predictions/matches/${enc(matchId!)}/options`) });
  if (!matchId) return <NeedMatch />;
  if (q.isLoading) return <Loading />;
  if (!q.data) return <Problem error={q.error} />;
  const o = q.data;
  const events = o.events.filter(e => KINDS.includes(e.kind ?? ''));
  const score = o.score ? `${o.home} ${o.score.home}–${o.score.away} ${o.away}` : `${o.home} v ${o.away}`;
  return (
    <View style={{ gap: spacing.s }}>
      <Muted>{tr('Call the series winner, the final score, how many maps it goes and who takes the next map. Free to play: you use Play Points, which have no cash value.')}</Muted>
      <Heading>{score}</Heading>
      {o.status === 'live' && o.clock ? <Muted>{o.clock}</Muted> : null}
      {!events.length ? (
        <Muted>{o.status === 'pre' ? tr('Not open yet. These markets appear here once the series is priced, before the first map.') : o.status === 'live' ? tr('No series markets are open on this match. They are only offered on best-of series.') : tr('This series is over. Your picks have settled and no markets are open.')}</Muted>
      ) : events.map(e => <Market key={e.eventId} e={e} matchId={matchId} />)}
      <Problem error={q.error} />
    </View>
  );
}
