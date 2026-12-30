/** Halftime debates: at the break, pick a side and argue it for a short time while the room votes. Text turns; voice only when switched on. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Field, Heading, Loading, Muted, Problem, requireSignIn } from '@/components/ui';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';
import { usePhase } from './matchStatus';

interface Debate {
  debateId: string; topic?: string; status: string; phase: string; secondsLeft?: number; sides: Record<string, { name?: string; team?: string } | undefined>;
  tally?: { home: number; away: number; total: number }; minVotes?: number; winnerSide?: string; noWinnerReason?: string; you?: { role?: string; votedFor?: string | null };
  turns?: { turnId: string; side?: string; text?: string; name?: string }[];
}
interface View_ { enabled: boolean; onBreak: boolean; queue?: { home: number; away: number }; transport?: string; debateSeconds?: number; active: Debate[]; recent: Debate[]; you?: { ticket?: unknown; debateId?: string | null }; teams?: { home?: string; away?: string } }

function DebateCard({ d, matchId, teams }: { d: Debate; matchId: string; teams: { home: string; away: string } }) {
  const client = useQueryClient();
  const { signedIn } = useSession();
  const [text, setText] = useState('');
  const full = useQuery({ queryKey: ['debate', d.debateId], retry: false, refetchInterval: d.status === 'live' ? 6_000 : false, queryFn: () => api<Debate>(`/debates/${enc(d.debateId)}`) });
  const x = full.data ?? d;
  const after = () => { client.invalidateQueries({ queryKey: ['debates', matchId] }); client.invalidateQueries({ queryKey: ['debate', d.debateId] }); };
  const turn = useMutation({ mutationFn: () => api(`/debates/${enc(d.debateId)}/turn`, { body: { text: text.trim() } }), onSuccess: () => { setText(''); after(); } });
  const vote = useMutation({ mutationFn: (side: string) => api(`/debates/${enc(d.debateId)}/vote`, { body: { side } }), onSuccess: after });
  const role = x.you?.role;
  const debating = x.phase === 'debating' && (role === 'home' || role === 'away');
  const name = (s: 'home' | 'away') => teams[s];
  return (
    <Card title={x.topic ?? tr('Halftime debate')} detail={[x.status === 'live' ? x.phase : x.status, x.secondsLeft != null && x.status === 'live' ? `${x.secondsLeft}s` : null].filter(Boolean).join(' · ')}>
      {(x.turns ?? []).slice(-6).map(t => <Muted key={t.turnId}>{`${t.name ?? (t.side ? name(t.side as 'home') : '')}: ${t.text ?? ''}`}</Muted>)}
      {debating ? (
        <>
          <Field label={`${tr('Your turn, arguing for')} ${name(role as 'home')}`} value={text} onChangeText={setText} maxLength={1000} multiline />
          <Button label={tr('SEND')} disabled={!text.trim()} busy={turn.isPending} onPress={() => turn.mutate()} />
        </>
      ) : null}
      {x.phase === 'voting' || (x.phase === 'debating' && !debating) ? (
        x.you?.votedFor ? <Muted>{`${tr('You voted for')} ${name(x.you.votedFor as 'home')}`}</Muted> : role === 'home' || role === 'away' ? null : (
          <View style={{ flexDirection: 'row', gap: spacing.s }}>
            {(['home', 'away'] as const).map(s => <View key={s} style={{ flex: 1 }}><Button secondary label={`${tr('VOTE')} ${name(s).toUpperCase()}`} busy={vote.isPending && vote.variables === s} onPress={() => { if (requireSignIn(signedIn)) vote.mutate(s); }} /></View>)}
          </View>
        )
      ) : null}
      {x.tally ? <Muted>{`${name('home')} ${x.tally.home} · ${name('away')} ${x.tally.away}`}</Muted> : null}
      {x.status === 'finished' ? <Muted>{x.winnerSide ? `${tr('Winner')}: ${name(x.winnerSide as 'home')}` : x.noWinnerReason ?? tr('No winner')}</Muted> : null}
      <Problem error={turn.error ?? vote.error ?? full.error} />
    </Card>
  );
}

export default function DebatesFeature({ matchId }: FeatureProps) {
  const phase = usePhase(matchId);
  const client = useQueryClient();
  const { signedIn } = useSession();
  const q = useQuery({ queryKey: ['debates', matchId, signedIn], enabled: !!matchId, retry: false, refetchInterval: 10_000, queryFn: () => api<View_>(`/debates/match/${enc(matchId!)}`) });
  const refresh = () => client.invalidateQueries({ queryKey: ['debates', matchId] });
  const join = useMutation({ mutationFn: (side: string) => api(`/debates/queue`, { body: { matchId, side } }), onSuccess: refresh });
  const leave = useMutation({ mutationFn: () => api(`/debates/queue/${enc(matchId!)}`, { method: 'DELETE' }), onSuccess: refresh });
  if (!matchId) return <Muted>{tr('Open a match to see its debates.')}</Muted>;
  if (q.isLoading) return <Loading />;
  const d = q.data;
  const teams = { home: d?.teams?.home ?? tr('Home'), away: d?.teams?.away ?? tr('Away') };
  const queued = !!d?.you?.ticket && !d?.you?.debateId;
  return (
    <View style={{ gap: spacing.s }}>
      <Muted>{tr('At the innings break or half time, pick a side and argue it for a minute while the room votes. Text turns by default. Free, Play Points only.')}</Muted>
      <Problem error={q.error} />
      {d && !d.enabled ? <Muted>{tr('Debates are not switched on right now.')}</Muted> : null}
      {d?.enabled && d.onBreak && !d.you?.debateId ? (
        <Card title={queued ? tr('You are in the queue') : tr('The break is on: argue a side')} detail={d.queue ? `${teams.home} ${d.queue.home} · ${teams.away} ${d.queue.away} ${tr('waiting')}` : undefined}>
          {queued ? <Button secondary label={tr('LEAVE THE QUEUE')} busy={leave.isPending} onPress={() => leave.mutate()} /> : (
            <View style={{ flexDirection: 'row', gap: spacing.s }}>
              {(['home', 'away'] as const).map(s => <View key={s} style={{ flex: 1 }}><Button label={`${tr('ARGUE')} ${teams[s].toUpperCase()}`} busy={join.isPending && join.variables === s} onPress={() => { if (requireSignIn(signedIn)) join.mutate(s); }} /></View>)}
            </View>
          )}
          <Problem error={join.error ?? leave.error} />
        </Card>
      ) : null}
      {d?.enabled && !d.onBreak && !d.active.length ? <Muted>{phase === 'finished' ? tr('This match has finished.') : phase === 'live' ? tr('Debates open at the innings break and half time.') : tr('Opens when the match is live, at the innings break or half time.')}</Muted> : null}
      {(d?.active ?? []).map(x => <DebateCard key={x.debateId} d={x} matchId={matchId} teams={teams} />)}
      {d?.recent?.length ? <Heading>{tr('Earlier debates')}</Heading> : null}
      {(d?.recent ?? []).map(x => <DebateCard key={x.debateId} d={x} matchId={matchId} teams={teams} />)}
    </View>
  );
}
