/** Series: every competition with a season on. Open one for its tables, teams and fixtures. */
import { View } from 'react-native';
import { Body, Card, Empty, go, Loading, Problem } from '@/components/ui';
import { byCompetition, useSeriesList } from '@/season/api';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

export default function Series(_: FeatureProps) {
  const q = useSeriesList('cricket');
  const groups = byCompetition(q.data?.items ?? []);
  return (
    <>
      <Body>{tr('Tournaments and leagues: standings, teams and every fixture in one place.')}</Body>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {q.data && !groups.length ? <Empty>{tr('No series listed yet. They appear as soon as a tournament is scheduled.')}</Empty> : null}
      <View style={{ gap: spacing.s }}>
        {groups.map(g => {
          const main = g.parts.find(p => /league|^$/i.test(p.part ?? '')) ?? g.parts[0]!;
          const live = g.parts.some(p => p.status === 'live');
          const detail = [live ? tr('Live now') : main.status, main.season, main.teamCount ? `${main.teamCount} ${tr('teams')}` : '', g.parts.length > 1 ? `${g.parts.length} ${tr('parts')}` : ''].filter(Boolean).join(' · ');
          return <Card key={g.competition} icon="emoji-events" title={g.competition} detail={detail} onPress={() => go(`/season/${main.seriesId}`)} />;
        })}
      </View>
    </>
  );
}
