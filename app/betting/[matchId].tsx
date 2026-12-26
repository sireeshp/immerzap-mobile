/** One match: live score and markets. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { api } from '@/api/http';
import { Body, Chip, go, Heading, Loading, Muted, Problem, Screen, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { scoreLine, toggleLeg, useSlip, type Match } from '@/play/betting';
import { BetSlip } from '@/play/BetSlip';
import { useFollow } from '@/play/follow';
import { useLiveScore } from '@/play/liveScore';
import { useExperience } from '@/play/betMode';
import { useSession } from '@/state/session';
import { PlaySafe } from '@/play/PlaySafe';
import { useCan } from '@/predict/api';
import { tr } from '@/i18n/tr';

export default function MatchScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const legs = useSlip();
  const exp = useExperience();
  const match = useQuery({
    queryKey: ['betting', 'match', matchId],
    queryFn: () => api<Match & { simulated?: boolean }>(`/betting/matches/${encodeURIComponent(matchId)}`),
    refetchInterval: q => (q.state.data?.refreshSec ?? 5) * 1000,
  });
  useLeaveIfDisabled(match.error);
  const m = match.data;
  const { signedIn } = useSession();
  const live = useLiveScore(m);
  const follow = useFollow(m?.matchId, m?.following);
  const create = useCan('createPrediction');

  return (
    <Screen title={m ? `${m.home} v ${m.away}` : 'Match'} chips={m?.simulated}>
      {match.isLoading ? <Loading /> : null}
      <Problem error={match.error} />
      {m ? (
        <>
          <Body>{scoreLine(m)}</Body>
          {signedIn && m.status !== 'finished' ? (
            <Chip label={follow.on ? '🔔 Alerts on for this match' : '🔕 Get alerts for this match'} on={follow.on} disabled={follow.toggle.isPending} onPress={() => follow.toggle.mutate()} />
          ) : null}
          <Problem error={follow.toggle.error} />
          {live.available && m.status !== 'finished' ? <Chip label={live.on ? 'Lock-screen score on' : 'Show score on lock screen'} on={live.on} onPress={() => { live.toggle(); }} /> : null}
          {live.error ? <Muted>{live.error}</Muted> : null}
          <Muted>{m.league}{m.lastEvent ? ` · ${m.lastEvent}` : ''}{m.suspended ? ' · Markets paused' : ''}</Muted>
          {m.markets?.map(market => (
            <Wrap key={market.marketKey}>
              <Heading>{market.name}</Heading>
              <Wrap>
                {market.selections.map(s => (
                  <Chip
                    key={s.selectionId}
                    label={exp.showOdds ? `${s.label}  ${s.odds.toFixed(2)}` : s.label}
                    disabled={market.suspended || m.status === 'finished'}
                    on={legs.some(l => l.selectionId === s.selectionId)}
                    onPress={() => toggleLeg({ ...s, matchId: m.matchId, match: `${m.home} v ${m.away}`, market: market.name })}
                  />
                ))}
              </Wrap>
            </Wrap>
          ))}
        </>
      ) : null}
      {m && create ? <Chip label={tr('Create a challenge for this match')} onPress={() => go(`/predict/create?matchId=${encodeURIComponent(m.matchId)}`)} /> : null}
      <BetSlip simulated={m?.simulated} />
      <PlaySafe />
    </Screen>
  );
}
