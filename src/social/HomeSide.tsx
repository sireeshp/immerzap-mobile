/** The two side panels of desktop Home: your record on the left, what is next and what is trending on the right. */
import { useQuery } from '@tanstack/react-query';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { useContainer } from '@/api/client';
import { Button, go } from '@/components/ui';
import { usePredictSummary } from '@/play/betMode';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

const Row = ({ label, value, onPress }: { label: string; value: string; onPress?: () => void }) => (
  <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={styles.row}>
    <Text style={styles.label} numberOfLines={1}>{label}</Text>
    <Text style={styles.value}>{value}</Text>
  </Pressable>
);

export function HomeLeft() {
  const { signedIn } = useSession();
  const s = usePredictSummary(signedIn).data;
  if (!signedIn || !s) return null;
  const settled = s.correct + s.wrong;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{tr('Your record')}</Text>
      <Row label={tr('Play Points')} value={s.totalPoints.toLocaleString()} />
      <Row label={tr('Open picks')} value={String(s.pending)} />
      <Row label={tr('Correct')} value={settled ? `${Math.round((100 * s.correct) / settled)}%` : '–'} />
      <Button secondary label={tr('Go to My play')} onPress={() => go('/screen/screen_my_play')} />
    </View>
  );
}

const when = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const today = new Date().toDateString() === d.toDateString();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return today ? `${tr('Today')} ${time}` : `${d.toLocaleDateString([], { weekday: 'short' })} ${time}`;
};

export function HomeRight() {
  const home = useContainer('container_home').data;
  const trending = useQuery({ queryKey: ['tags', 'trending'], staleTime: 120_000, retry: false, queryFn: () => api<{ items: { tag: string; posts: number }[] }>('/hashtags/trending?limit=5') });
  const next = (home?.modules ?? []).flatMap(m => m.items ?? [])
    .filter(i => i.contentType === 'betting.event' && i.info?.betting?.startTime && i.info.betting.status !== 'live' && !i.info.betting.isLive)
    .sort((a, b) => String(a.info!.betting!.startTime).localeCompare(String(b.info!.betting!.startTime)))
    .filter((i, n, all) => all.findIndex(o => o.info?.betting?.matchId === i.info?.betting?.matchId) === n)
    .slice(0, 3);
  const tags = trending.data?.items ?? [];
  return (
    <View style={{ gap: spacing.m }}>
      {next.length ? (
        <View style={styles.card}>
          <Text style={styles.title}>{tr('Up next')}</Text>
          {next.map(i => <Row key={i.contentId} label={i.info?.betting?.match ?? i.info?.title ?? ''} value={when(i.info?.betting?.startTime)} onPress={() => i.info?.betting?.matchId && go(`/match/${encodeURIComponent(i.info.betting.matchId)}`)} />)}
        </View>
      ) : null}
      {tags.length ? (
        <View style={styles.card}>
          <Text style={styles.title}>{tr('Trending')}</Text>
          {tags.map(t => <Row key={t.tag} label={`#${t.tag}`} value={t.posts.toLocaleString()} onPress={() => go(`/social/tag/${encodeURIComponent(t.tag)}`)} />)}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  title: { color: colors.text, fontSize: sizes.xl, ...typography.title },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.m, backgroundColor: colors.surfaceHi, borderRadius: radius.md, paddingHorizontal: spacing.m, paddingVertical: spacing.m },
  label: { flex: 1, color: colors.text, fontSize: sizes.m, fontWeight: '600' },
  value: { color: colors.textMuted, fontSize: sizes.s, ...typography.mono },
});
