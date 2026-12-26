/** Every competition with a season on, one card each. */
import { View } from 'react-native';
import { Card, Empty, Loading, Problem, Screen, go } from '@/components/ui';
import { byCompetition, useSeriesList } from '@/season/api';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export default function Seasons() {
  const q = useSeriesList('cricket');
  const groups = byCompetition(q.data?.items ?? []);
  return (
    <Screen title={tr('Seasons')}>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {q.data && !groups.length ? <Empty>{tr('No seasons listed yet.')}</Empty> : null}
      <View style={{ gap: spacing.s }}>
        {groups.map(g => {
          const main = g.parts.find(p => /league|^$/i.test(p.part ?? '')) ?? g.parts[0]!;
          const live = g.parts.some(p => p.status === 'live');
          return <Card key={g.competition} title={g.competition} detail={[live ? 'Live now' : main.status, main.season, main.teamCount ? `${main.teamCount} teams` : '', g.parts.length > 1 ? `${g.parts.length} parts` : ''].filter(Boolean).join(' · ')} onPress={() => go(`/season/${main.seriesId}`)} />;
        })}
      </View>
    </Screen>
  );
}
