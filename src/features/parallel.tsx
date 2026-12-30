/** Parallel Universe: the live over against the same over from a real past match (the ghost). Call whether it beats, matches or falls short. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Chip, Heading, Loading, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import type { ParallelView, Round } from '@/match/Games';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';
import { opensWhenLive, usePhase } from './matchStatus';

const CHOICE: Record<string, string> = { beat: 'Beats the ghost', match: 'Matches it', fall_short: 'Falls short' };
interface Pack { packId: string; name: string; description?: string; player?: string; year?: string | number; priceCredits: number; owned: boolean }
const score = (o?: { runs?: number; wkts?: number }) => (o ? `${o.runs ?? '?'}/${o.wkts ?? '?'}` : '?');

function Pick({ r, matchId, packs }: { r: Round; matchId: string; packs: Pack[] }) {
  const client = useQueryClient();
  const { signedIn } = useSession();
  const owned = packs.find(p => p.owned);
  const pick = useMutation({
    mutationFn: (choice: string) => api(`/parallel/${enc(r.roundId)}/pick`, { body: { choice, ...(owned ? { packId: owned.packId } : {}) } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['parallel', matchId] }),
  });
  return (
    <Card title={r.question ?? tr('This over against the ghost')} detail={[`${tr('Over')} ${r.over}`, r.live?.score, r.open && r.secondsLeft != null ? `${r.secondsLeft}s ${tr('left')}` : null].filter(Boolean).join(' · ')}>
      {r.story ? <Muted>{r.story}</Muted> : null}
      <Wrap>
        {(r.choices ?? ['beat', 'match', 'fall_short']).map(c => (
          <Chip key={c} label={tr(CHOICE[c] ?? c)} on={r.you?.choice === c} disabled={!r.open || !!r.you?.picked || pick.isPending} onPress={() => { if (requireSignIn(signedIn)) pick.mutate(c); }} />
        ))}
      </Wrap>
      {r.you?.picked ? <Muted>{tr('Your call is in. The result shows when the over ends.')}</Muted> : null}
      {owned ? <Muted>{`${tr('Playing against your Legend Ghost')}: ${owned.name}`}</Muted> : null}
      {r.rule?.text ? <Muted>{r.rule.text}</Muted> : null}
      <Problem error={pick.error} />
    </Card>
  );
}

function Past({ r }: { r: Round }) {
  const verdict = r.you?.picked ? (r.you.correct ? tr('You were right') : tr('Not this time')) : tr('You did not play');
  return <Card title={`${tr('Over')} ${r.over}: ${score(r.result?.real)} ${tr('against the ghost')} ${score(r.result?.ghost)}`} detail={[verdict, r.you?.points ? `+${r.you.points} ${tr('points')}` : null, r.correctPct != null ? `${r.correctPct}% ${tr('got it')}` : null].filter(Boolean).join(' · ')} />;
}

export default function ParallelFeature({ matchId }: FeatureProps) {
  const phase = usePhase(matchId);
  const client = useQueryClient();
  const { signedIn } = useSession();
  const q = useQuery({ queryKey: ['parallel', matchId], enabled: !!matchId, retry: false, refetchInterval: 12_000, queryFn: () => api<ParallelView & { depth?: { upgrade?: { message?: string } } }>(`/parallel/match/${enc(matchId!)}`) });
  const pk = useQuery({ queryKey: ['parallel', matchId, 'packs', signedIn], enabled: !!matchId, retry: false, queryFn: () => api<{ items: Pack[] }>(`/parallel/packs?matchId=${enc(matchId!)}`) });
  const buy = useMutation({
    mutationFn: (id: string) => api(`/parallel/packs/${enc(id)}/buy`, { body: { matchId } }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['parallel', matchId] }); client.invalidateQueries({ queryKey: ['points'] }); },
  });
  if (!matchId) return <Muted>{tr('Open a match to play Parallel Universe.')}</Muted>;
  if (q.isLoading) return <Loading />;
  const d = q.data;
  const packs = pk.data?.items ?? [];
  return (
    <View style={{ gap: spacing.s }}>
      <Muted>{tr('Each over, the server replays the same over from a real past match, the ghost. Call whether the live over beats it, matches it or falls short. Free, Play Points only.')}</Muted>
      <Problem error={q.error} />
      {d?.current ? <Pick r={d.current} matchId={matchId} packs={packs} /> : <Muted>{phase === 'live' ? tr('No round is open. The next one opens with the next over.') : tr(opensWhenLive(phase) || 'No round is open.')}</Muted>}
      {d?.recent?.length ? <Heading>{tr('Recent overs')}</Heading> : null}
      {(d?.recent ?? []).map(r => <Past key={r.roundId} r={r} />)}
      {d?.depth?.upgrade ? <Muted>{d.depth.upgrade.message ?? tr('Side-by-side overs open at a higher analysis depth.')}</Muted> : null}
      {packs.length ? <Heading>{tr('Legend Ghosts')}</Heading> : null}
      {packs.map(p => (
        <Card key={p.packId} title={p.name} detail={[p.player, p.year, p.description].filter(Boolean).join(' · ') || undefined}>
          {p.owned ? <Muted>{tr('Unlocked for this match.')}</Muted> : <Button secondary label={`${tr('UNLOCK FOR')} ${p.priceCredits} ${tr('CREDITS')}`} busy={buy.isPending && buy.variables === p.packId} onPress={() => { if (requireSignIn(signedIn)) buy.mutate(p.packId); }} />}
        </Card>
      ))}
      <Problem error={buy.error} />
    </View>
  );
}
