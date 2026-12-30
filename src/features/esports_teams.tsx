/** Esports teams: both rosters, the tournament table, head to head and recent form. Draws what the data provider has; says so when it has nothing yet. */
import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';
import { api } from '@/api/http';
import { Card, Loading, Muted, Problem } from '@/components/ui';
import { TeamsTab } from '@/match/Esports';
import { enc } from '@/social/api';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import { NeedMatch, useMatchPlay, whenText } from './_shared';
import type { FeatureProps } from './registry';

interface Info {
  available?: boolean; rosters?: { home?: unknown[]; away?: unknown[] }; standings?: unknown[]; headToHead?: { played?: number };
  form?: { home?: { form?: string }; away?: { form?: string } }; teams?: { home?: { name?: string }; away?: { name?: string } };
}

export default function EsportsTeams({ matchId }: FeatureProps) {
  const q = useQuery({ queryKey: ['esports', matchId], enabled: !!matchId, retry: false, queryFn: () => api<Info>(`/sports/matches/${enc(matchId!)}/esports`) });
  const play = useMatchPlay(matchId);
  if (!matchId) return <NeedMatch />;
  if (q.isLoading) return <Loading />;
  if (!q.data) return <Problem error={q.error} />;
  const d = q.data;
  const form = [[d.teams?.home?.name, d.form?.home?.form], [d.teams?.away?.name, d.form?.away?.form]].filter(([, f]) => !!f);
  const has = !!(d.rosters?.home?.length || d.rosters?.away?.length || d.standings?.length || d.headToHead?.played || form.length);
  return (
    <View style={{ gap: spacing.m }}>
      <Muted>{tr('Who is playing, how the tournament table stands and how these two teams have met before.')}</Muted>
      {form.length ? (
        <Card title={tr('Recent form')} detail={tr('Newest first. W is a win, L a loss.')}>
          {form.map(([n, f]) => <Muted key={String(n)}>{`${n ?? ''}: ${String(f).split('').join(' ')}`}</Muted>)}
        </Card>
      ) : null}
      {has ? <TeamsTab matchId={matchId} /> : (
        <Muted>{`${tr('Team details are not available for this match yet.')} ${whenText(play.data?.guide?.phase, { before: 'Rosters, the table and head to head are filled in as the data provider publishes them, usually close to the start.', during: 'The data provider has not sent rosters or standings for this match.', after: 'The data provider has no team details saved for this match.' })}`}</Muted>
      )}
    </View>
  );
}
