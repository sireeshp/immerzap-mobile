/** Predict around one match: who of your friends is watching, challenges, questions people made, and the way to the boards. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, go, Loading, Muted, Problem } from '@/components/ui';
import { usePredictSummary } from '@/play/betMode';
import { useBoard, useCan, useCommunity, useSocial } from '@/predict/api';
import { Box, ChallengeCard, CommunityCard, More } from '@/predict/parts';
import { useSession } from '@/state/session';
import { colors, sizes, spacing } from '@/theme/tokens';
import type { MatchExperience } from './api';
import { tr } from '@/i18n/tr';

/** Where you stand, in one bar: your rank, streak, shields and badges. Opens the boards. */
export function MatchStanding({ matchId }: { matchId?: string } = {}) {
  const { signedIn } = useSession();
  const boards = useCan('leaderboards');
  const badges = useCan('badges');
  const summary = usePredictSummary(signedIn).data;
  const board = useBoard('global', 'all').data;
  const here = useQuery({ queryKey: ['standing', matchId], enabled: signedIn && !!matchId, retry: false, refetchInterval: 30_000, queryFn: () => api<{ rank?: number | null; of?: number; points?: number; picks?: number }>(`/predictions/matches/${encodeURIComponent(matchId!)}/standing`) }).data;
  if (!signedIn || !(boards || badges) || !summary) return null;
  const rank = board?.me?.rank;
  const parts = [here?.rank ? `This match #${here.rank}${here.of ? ` of ${here.of}` : ''}${here.points != null ? ` (${here.points > 0 ? '+' : ''}${here.points})` : ''}` : rank ? `Rank #${rank}` : null, `Streak ${summary.streak}`, `${summary.shields} shield${summary.shields === 1 ? '' : 's'}`, `${summary.badges?.length ?? 0} badges`].filter(Boolean);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={tr('Leaderboard, badges and shields')} style={styles.standing} onPress={() => go(boards ? '/predict/leaderboard' : '/predict/achievements')}>
      <Text style={styles.standingText} numberOfLines={1}>{parts.join(' · ')}</Text>
      <Text style={styles.small}>{tr('Leaderboard · Badges and shields ›')}</Text>
    </Pressable>
  );
}

/** Friends watching this match, and challenges waiting for you. */
export function MatchFriends({ data }: { data: MatchExperience }) {
  const { signedIn } = useSession();
  const friends = useCan('challengeFriends');
  const social = useSocial(data.matchId, signedIn && friends);
  if (!signedIn || !friends) return null;
  const watching = social.data?.friends.filter(f => f.isWatching) ?? [];
  const pending = social.data?.items.filter(c => c.status === 'pending') ?? [];
  return (
    <View style={{ gap: spacing.m }}>
      <Box>
        <Text style={styles.h}>{tr('Friends')}</Text>
        {social.isLoading ? <Loading /> : null}
        <Problem error={social.error} />
        {social.data && !social.data.friends.length ? (
          <>
            <Muted>{tr('Follow people back to see them here.')}</Muted>
            <Button secondary label={tr('Find friends')} onPress={() => go('/search')} />
          </>
        ) : null}
        {social.data?.friends.slice(0, 6).map(f => (
          <View key={f.userId} style={styles.row}>
            <Text style={[styles.dot, { color: f.presence === 'online' ? colors.betting : colors.textDim }]}>●</Text>
            <Text style={styles.name} numberOfLines={1}>{f.displayName}</Text>
            <Text style={styles.small}>{f.isWatching ? 'watching' : f.presence === 'online' ? 'online' : ''}{f.sharedPredictions ? ` · ${f.sharedPredictions} shared` : ''}</Text>
          </View>
        ))}
        {watching.length ? <Muted>{watching.length} {tr('watching this match.')}</Muted> : null}
      </Box>
      {pending.map(c => <ChallengeCard key={c.challengeId} c={c} />)}
    </View>
  );
}

/** Questions people made about this match, and the way to make your own. */
export function MatchCommunity({ data }: { data: MatchExperience }) {
  const { signedIn } = useSession();
  const community = useCan('communityPredictions');
  const id = data.matchId;
  const mine = useCommunity('community', id, community);
  if (!signedIn || !community) return null;
  const list = (mine.data ?? []).slice(0, 3);
  return (
    <View style={{ gap: spacing.m }}>
      {mine.isLoading ? <Loading /> : null}
      {list.map(p => <CommunityCard key={p.predictionId} p={p} />)}
      <Button secondary label={tr('CREATE A CHALLENGE')} onPress={() => go(`/predict/create?matchId=${encodeURIComponent(id)}`)} />
      {(mine.data?.length ?? 0) > 3 ? <More label={tr('All community predictions')} to={`/predict/community?matchId=${encodeURIComponent(id)}`} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  h: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  dot: { fontSize: 10 },
  name: { flex: 1, color: colors.text, fontSize: sizes.m },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  standing: { borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.m, gap: 2 },
  standingText: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
});
