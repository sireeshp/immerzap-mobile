/** Badges and shields: what is earned, what is close, and how many streak-savers are left. */
import { ScrollView, Text, View } from 'react-native';
import { Loading, Muted, Problem, Screen } from '@/components/ui';
import { useAchievements } from '@/predict/api';
import { BadgeTile, Box, SignedIn } from '@/predict/parts';
import { useRoomy } from '@/theme/roomy';
import { colors, sizes } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export default function AchievementsScreen() {
  const { gutter } = useRoomy();
  const q = useAchievements();
  const d = q.data;
  return (
    <Screen title={tr('Badges and shields')} fill wide={720 + gutter * 2}>
      <ScrollView contentContainerStyle={{ padding: gutter, gap: 12, paddingBottom: 80, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <SignedIn what="your badges">
          {q.isLoading ? <Loading /> : null}
          <Problem error={q.error} />
          {d?.nextAchievement ? (
            <Box hot>
              <Text style={{ color: colors.text, fontSize: sizes.l, fontWeight: '800' }}>{tr('Next:')} {d.nextAchievement.name}</Text>
              <Muted>{d.nextAchievement.progress.current} {tr('of')} {d.nextAchievement.progress.target}</Muted>
            </Box>
          ) : null}
          {d?.protection ? <Muted>{tr('Streak savers left:')} {d.protection.available} {tr('of')} {d.protection.max}{tr('. Put one on a pick to keep your streak if it misses.')}</Muted> : null}
          {d?.shields?.length ? (
            <Box>
              <Text style={{ color: colors.text, fontSize: sizes.l, fontWeight: '800' }}>{tr('Shields')}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {d.shields.map(s => <Text key={s.shieldId} style={{ color: s.color ?? colors.text, opacity: s.status === 'active' ? 1 : 0.6, fontWeight: '700', fontSize: sizes.m }}>{s.name}{s.status === 'active' ? ' · active' : ''}</Text>)}
              </View>
            </Box>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{d?.badges.map(b => <BadgeTile key={b.badgeId} b={b} />)}</View>
        </SignedIn>
      </ScrollView>
    </Screen>
  );
}
