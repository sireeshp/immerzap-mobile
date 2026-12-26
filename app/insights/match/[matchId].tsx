/** One match: recap, moments, players, tactics and heatmap. Empty without a data feed. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/http';
import { Body, Button, Card, go, Heading, Muted, Problem, requireSignIn, Screen, Windowed } from '@/components/ui';
import { Buddy } from '@/play/Buddy';
import { Moment, type MomentClip } from '@/play/Moment';
import { PlayerCard, type Player } from '@/play/PlayerCard';
import { useSession } from '@/state/session';
import { colors } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Team { samples: number; thirds: { defensive: number; middle: number; attacking: number }; width: number }
interface Heat { samples: number; intensity: number[][] }

const percent = (v: number) => `${Math.round(v * 100)}%`;

export default function MatchInsightsScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const { signedIn } = useSession();
  const [playing, setPlaying] = useState('');
  const base = `/matches/${encodeURIComponent(matchId)}`;
  const moments = useQuery({ queryKey: ['match', matchId, 'moments'], queryFn: () => api<{ items: MomentClip[] }>(`${base}/moments`) });
  const players = useQuery({ queryKey: ['match', matchId, 'players'], queryFn: () => api<{ items: Player[] }>(`${base}/players`) });
  const tactics = useQuery({ queryKey: ['match', matchId, 'tactics'], queryFn: () => api<{ teams: Record<string, Team> }>(`${base}/tactics`) });
  const heat = useQuery({ queryKey: ['match', matchId, 'heatmap'], queryFn: () => api<Heat>(`${base}/heatmap`) });
  const recap = useMutation({ mutationFn: () => api<{ recap: string }>(`${base}/recap`) });
  const teams = Object.entries(tactics.data?.teams ?? {});

  return (
    <Screen title={tr('Match insights')}>
      <Problem error={moments.error ?? players.error ?? tactics.error ?? heat.error} />
      <Button label={tr('CATCH ME UP (1 AI CREDIT)')} busy={recap.isPending} onPress={() => requireSignIn(signedIn) && recap.mutate()} />
      <Problem error={recap.error} />
      {recap.error?.message === 'Not enough AI credits' ? <Button secondary label={tr('SEE PLANS')} onPress={() => go('/account/plans')} /> : null}
      {recap.data ? <Body>{recap.data.recap}</Body> : null}

      <Buddy matchId={matchId} />

      <Heading>{tr('Moments')}</Heading>
      {moments.data && !moments.data.items.length ? <Muted>{tr('None yet.')}</Muted> : null}
      {moments.data ? <Windowed items={moments.data.items} noun="moments" render={m => (
        <Card key={m.momentId} icon="play-circle-outline" title={m.title} detail={m.tags.join(', ')} onPress={() => setPlaying(playing === m.momentId ? '' : m.momentId)}>
          {playing === m.momentId && (m.clipUrl || m.videoUrl)?.startsWith('https://') ? <Moment clip={m} /> : null}
        </Card>
      )} /> : null}

      <Heading>{tr('Tactics')}</Heading>
      {tactics.data && !teams.length ? <Muted>{tr('No tracking data for this match.')}</Muted> : null}
      {teams.map(([name, t]) => (
        <Card key={name} title={name} detail={`Defence ${percent(t.thirds.defensive)} · Middle ${percent(t.thirds.middle)} · Attack ${percent(t.thirds.attacking)} · Width ${percent(t.width)}`} />
      ))}
      {heat.data?.samples ? (
        <>
          <Heading>{tr('Heatmap')}</Heading>
          <View accessible accessibilityLabel={tr('Heatmap of player positions')} style={{ borderWidth: 1, borderColor: colors.border }}>
            {heat.data.intensity.map((row, r) => (
              <View key={r} style={{ flexDirection: 'row' }}>
                {row.map((v, c) => (
                  <View key={c} style={{ flex: 1, aspectRatio: 1 }}>
                    <View style={{ flex: 1, backgroundColor: colors.brand, opacity: v }} />
                  </View>
                ))}
              </View>
            ))}
          </View>
          <Muted>{tr('Own goal on the left, opponent\'s goal on the right.')}</Muted>
        </>
      ) : null}

      <Heading>{tr('Players in focus')}</Heading>
      {players.data && !players.data.items.length ? <Muted>{tr('None yet.')}</Muted> : null}
      {players.data?.items.map(p => <PlayerCard key={p.playerId} player={p} />)}
    </Screen>
  );
}
