/** The live strip at the top of Predict: what is open in this match right now, one tap away in a dialog over the score. Before the start it says what will open. */
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSession } from '@/state/session';
import { Heading, Muted } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { useMatchPhase } from '@/features/matchStatus';
import { openTogether, useTogether, type TogetherItem } from './Together';

/** The quick, timed features. The server only lists the ones that are open in this phase of the match. */
const MOMENTS = new Set(['screen_scenarios', 'screen_parallel', 'screen_micro_quests', 'screen_debates', 'screen_billboards', 'screen_squad_battle', 'screen_pulse']);

const COMING = 'What-if at the next break, Parallel Universe each over, micro-quests, debates at half time and player momentum open once the match is live.';

export function LiveMoments({ matchId, status, over }: { matchId: string; status: string; over: boolean }) {
  const { signedIn } = useSession();
  const q = useTogether(matchId, !over);
  const ph = useMatchPhase(over ? undefined : matchId).data;
  if (over) return null;
  const live = status === 'live';
  const items = (q.data?.modules ?? []).flatMap(m => m.items).filter((i: TogetherItem) => !!i.action?.screenId && MOMENTS.has(i.action.screenId));
  const starts = ph?.startsAt ? new Date(ph.startsAt) : null;
  if (!live) return <View style={styles.soon}><Muted>{`${starts && !isNaN(+starts) ? `${tr('Starts')} ${starts.toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}. ` : ''}${tr(COMING)}`}</Muted></View>;
  if (!items.length) return null;
  return (
    <View testID="live-moments" style={{ gap: spacing.xs, marginBottom: spacing.m }}>
      <Heading>{tr('Open in this match')}</Heading>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.s }}>
        {items.map(i => (
          <Pressable key={i.contentId} accessibilityRole="button" style={styles.card} onPress={() => { openTogether(matchId, i, signedIn).catch(() => undefined); }}>
            <Text style={styles.title} numberOfLines={1}>{i.info?.title}</Text>
            {i.info?.subtitle ? <Muted>{i.info.subtitle}</Muted> : null}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  soon: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.m, marginBottom: spacing.m },
  card: { width: 220, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.predict, padding: spacing.m, gap: 2 },
  title: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
});
