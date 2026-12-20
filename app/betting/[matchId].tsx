/** One match: live score and markets. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { api } from '@/api/http';
import { Body, Chip, Heading, Loading, Muted, Problem, Screen, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { scoreLine, toggleLeg, useSlip, type Match } from '@/play/betting';
import { BetSlip } from '@/play/BetSlip';
import { PlaySafe } from '@/play/PlaySafe';

export default function MatchScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const legs = useSlip();
  const match = useQuery({
    queryKey: ['betting', 'match', matchId],
    queryFn: () => api<Match & { simulated?: boolean }>(`/betting/matches/${encodeURIComponent(matchId)}`),
    refetchInterval: q => (q.state.data?.refreshSec ?? 5) * 1000,
  });
  useLeaveIfDisabled(match.error);
  const m = match.data;

  return (
    <Screen title={m ? `${m.home} v ${m.away}` : 'Match'} chips={m?.simulated}>
      {match.isLoading ? <Loading /> : null}
      <Problem error={match.error} />
      {m ? (
        <>
          <Body>{scoreLine(m)}</Body>
          <Muted>{m.league}{m.lastEvent ? ` · ${m.lastEvent}` : ''}{m.suspended ? ' · Markets paused' : ''}</Muted>
          {m.markets?.map(market => (
            <Wrap key={market.marketKey}>
              <Heading>{market.name}</Heading>
              <Wrap>
                {market.selections.map(s => (
                  <Chip
                    key={s.selectionId}
                    label={`${s.label}  ${s.odds.toFixed(2)}`}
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
      <BetSlip simulated={m?.simulated} />
      <PlaySafe />
    </Screen>
  );
}
