/** The ten best predictors on this match, drawn on every match page (live, coming up and finished). */
import { useQuery } from '@tanstack/react-query';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { go, Muted } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Row { rank: number; userId?: string; displayName?: string | null; handle?: string | null; points?: number; correct?: number; you?: boolean; mine?: boolean }
interface Board { items?: Row[]; leaderboard?: Row[]; me?: Row | null; of?: number }

export function MatchTop10({ matchId }: { matchId: string }) {
  const { user } = useSession();
  const q = useQuery({
    queryKey: ['match', matchId, 'top10'],
    enabled: !!matchId,
    retry: false,
    refetchInterval: 30_000,
    queryFn: () => api<Board>(`/predictions/matches/${encodeURIComponent(matchId)}/leaderboard?limit=10`),
  });
  // A server without this board yet (404) leaves the card out rather than drawing an error.
  if (q.error) return null;
  if (q.isLoading || !q.data) return null;
  // Most points first.
  const rows = [...(q.data.items ?? q.data.leaderboard ?? [])].sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || a.rank - b.rank).slice(0, 10);
  const me = q.data.me;
  const isMe = (r: Row) => !!r.you || !!r.mine || (!!user?.userId && r.userId === user.userId);
  return (
    <View style={styles.card} accessibilityLabel={tr('Top 10 on this match')}>
      <Text style={styles.title}>{tr('Top 10 on this match')}</Text>
      {rows.length ? rows.map(r => (
        <Pressable key={`${r.rank}-${r.userId ?? r.displayName}`} accessibilityRole="button" disabled={!r.userId} style={[styles.row, isMe(r) && styles.me]} onPress={() => r.userId && go(`/people/${encodeURIComponent(r.userId)}`)}>
          <Text style={styles.rank}>{r.rank}</Text>
          <Text style={styles.name} numberOfLines={1}>{r.displayName ?? r.handle ?? 'Player'}{isMe(r) ? ' (you)' : ''}</Text>
          <Text style={styles.pts}>{r.points ?? 0} {tr('pts')}</Text>
        </Pressable>
      )) : <Muted>{tr('No picks yet. Be the first on the board.')}</Muted>}
      {me && !rows.some(isMe) ? (
        <View style={[styles.row, styles.me]}>
          <Text style={styles.rank}>{me.rank}</Text>
          <Text style={styles.name} numberOfLines={1}>{tr('You')}</Text>
          <Text style={styles.pts}>{me.points ?? 0} {tr('pts')}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  title: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, minHeight: 40, paddingHorizontal: spacing.s, borderRadius: radius.md },
  me: { backgroundColor: `${colors.predict}22` },
  rank: { width: 26, color: colors.textMuted, fontSize: sizes.m, fontWeight: '800', textAlign: 'center' },
  name: { flex: 1, color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  pts: { color: colors.predict, fontSize: sizes.m, fontWeight: '800' },
});
