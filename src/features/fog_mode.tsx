/** Fog-of-War: before kick-off, opt in to pick on instinct with no win odds, crowd or charts, for a Points multiplier. Cannot be undone. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Loading, Muted, Problem, SignedIn } from '@/components/ui';
import { enc } from '@/social/api';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';
import { usePhase } from './matchStatus';

interface Fog {
  enabled: boolean; entered: boolean; multiplier: number; canEnter: boolean; withheld: string[]; fogHits: number; note?: string;
  badge?: { name: string; hitsNeeded: number; hits: number; unlocked: boolean };
}
const NAME: Record<string, string> = { aiWinChances: 'AI win chances', crowdSentiment: 'Crowd sentiment', crowdIntelligence: 'Crowd intelligence', charts: 'Charts', wagonWheel: 'Wagon wheel' };

function Body({ matchId }: { matchId: string }) {
  const client = useQueryClient();
  const phase = usePhase(matchId);
  const q = useQuery({ queryKey: ['fog', matchId], retry: false, queryFn: () => api<Fog>(`/predictions/fog/${enc(matchId)}`) });
  const enter = useMutation({ mutationFn: () => api(`/predictions/fog/${enc(matchId)}/enter`, { method: 'POST' }), onSuccess: () => { client.invalidateQueries({ queryKey: ['fog', matchId] }); client.invalidateQueries({ queryKey: ['match'] }); } });
  if (q.isLoading) return <Loading />;
  const d = q.data;
  const started = phase === 'live' || phase === 'finished';
  return (
    <View style={{ gap: spacing.s }}>
      <Muted>{tr('Call it on instinct. In Fog-of-War you get no win odds, no crowd and no charts for this match, and a correct pick pays a multiplier of your Play Points. Play Points have no cash value.')}</Muted>
      <Problem error={q.error} />
      {d ? (
        <>
          {d.entered ? (
            <Card title={tr('You are in the fog for this match')} detail={`${tr('Correct picks pay')} x${d.multiplier}`}>
              <Muted>{`${tr('Hidden from you')}: ${d.withheld.map(w => tr(NAME[w] ?? w)).join(', ')}`}</Muted>
            </Card>
          ) : (
            <Card title={`x${d.multiplier} ${tr('on correct picks')}`}>
              {!d.enabled ? <Muted>{tr('Fog-of-War is not switched on right now.')}</Muted>
                : started ? <Muted>{phase === 'finished' ? tr('This match has finished.') : tr('This match has started, so it is too late to enter. You can enter the next one before it starts.')}</Muted>
                : <>
                    <Muted>{tr('Entering cannot be undone for this match. Your picks on it are tagged fog, and the hidden items stay hidden until it ends.')}</Muted>
                    <Button label={tr('ENTER THE FOG')} disabled={!d.canEnter} busy={enter.isPending} onPress={() => enter.mutate()} />
                  </>}
            </Card>
          )}
          <Problem error={enter.error} />
          {d.badge ? <Card title={d.badge.name} detail={d.badge.unlocked ? tr('Badge unlocked') : `${d.badge.hits} ${tr('of')} ${d.badge.hitsNeeded} ${tr('correct fog picks')}`} /> : null}
          {d.note ? <Muted>{d.note}</Muted> : null}
        </>
      ) : null}
    </View>
  );
}

export default function FogModeFeature({ matchId }: FeatureProps) {
  if (!matchId) return <Muted>{tr('Open a match that has not started to go into Fog-of-War.')}</Muted>;
  return <SignedIn why={tr('Sign in to play Fog-of-War.')}><Body matchId={matchId} /></SignedIn>;
}
