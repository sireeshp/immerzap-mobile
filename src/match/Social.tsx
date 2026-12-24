/** Predict around one match: who of your friends is watching, challenges, questions people made, and the way to the boards. */
import { StyleSheet, Text, View } from 'react-native';
import { Button, go, Loading, Muted, Problem } from '@/components/ui';
import { useCan, useCommunity, useSocial } from '@/predict/api';
import { Box, ChallengeCard, CommunityCard, More } from '@/predict/parts';
import { useSession } from '@/state/session';
import { colors, sizes, spacing } from '@/theme/tokens';
import type { MatchExperience } from './api';

export function MatchSocial({ data }: { data: MatchExperience }) {
  const { signedIn } = useSession();
  const friends = useCan('challengeFriends');
  const community = useCan('communityPredictions');
  const boards = useCan('leaderboards');
  const badges = useCan('badges');
  const id = data.matchId;
  const social = useSocial(id, signedIn && friends);
  const mine = useCommunity('community', id, community);
  if (!signedIn || !(friends || community || boards || badges)) return null;
  const watching = social.data?.friends.filter(f => f.isWatching) ?? [];
  const pending = social.data?.items.filter(c => c.status === 'pending') ?? [];
  const list = community ? (mine.data ?? []).slice(0, 3) : [];
  return (
    <View style={{ gap: spacing.m }}>
      {friends ? (
        <Box>
          <Text style={styles.h}>Friends</Text>
          {social.isLoading ? <Loading /> : null}
          <Problem error={social.error} />
          {social.data && !social.data.friends.length ? <Muted>Follow people back to see them here.</Muted> : null}
          {social.data?.friends.slice(0, 6).map(f => (
            <View key={f.userId} style={styles.row}>
              <Text style={[styles.dot, { color: f.presence === 'online' ? colors.betting : colors.textDim }]}>●</Text>
              <Text style={styles.name} numberOfLines={1}>{f.displayName}</Text>
              <Text style={styles.small}>{f.isWatching ? 'watching' : f.presence === 'online' ? 'online' : ''}{f.sharedPredictions ? ` · ${f.sharedPredictions} shared` : ''}</Text>
            </View>
          ))}
          {watching.length ? <Muted>{watching.length} watching this match.</Muted> : null}
        </Box>
      ) : null}
      {pending.map(c => <ChallengeCard key={c.challengeId} c={c} />)}
      {community ? (
        <>
          {mine.isLoading ? <Loading /> : null}
          {list.map(p => <CommunityCard key={p.predictionId} p={p} />)}
          <Button secondary label="CREATE A PREDICTION" onPress={() => go(`/predict/create?matchId=${encodeURIComponent(id)}`)} />
          {(mine.data?.length ?? 0) > 3 ? <More label="All community predictions" to={`/predict/community?matchId=${encodeURIComponent(id)}`} /> : null}
        </>
      ) : null}
      <View style={styles.links}>
        {boards ? <More label="Leaderboard" to="/predict/leaderboard" /> : null}
        {badges ? <More label="Badges and shields" to="/predict/achievements" /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  h: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  dot: { fontSize: 10 },
  name: { flex: 1, color: colors.text, fontSize: sizes.m },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  links: { flexDirection: 'row', gap: spacing.l, flexWrap: 'wrap' },
});
