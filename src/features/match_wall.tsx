/** Fan wall: chat and fan commentary on a match. The server checks every post; reuses the match page's wall. */
import { View } from 'react-native';
import { Muted } from '@/components/ui';
import { FanWall } from '@/match/Wall';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import { NeedMatch, useMatchPlay, whenText } from './_shared';
import type { FeatureProps } from './registry';

export default function MatchWall({ matchId }: FeatureProps) {
  const play = useMatchPlay(matchId);
  if (!matchId) return <NeedMatch />;
  const phase = play.data?.guide?.phase;
  return (
    <View style={{ gap: spacing.s }}>
      <Muted>{tr('Talk about the match with other fans. Chat is for quick reactions; Fan commentary is longer, written by fans (not official). Links and abuse are blocked, and three reports hide a post.')}</Muted>
      <Muted>{whenText(phase, { before: 'You can post before the start. Chat closes a few hours after the match ends.', during: 'The match is on: posts appear for everyone within seconds.', after: 'The match is over. You can read the chat, but posting closes a few hours after the end.' })}</Muted>
      <FanWall matchId={matchId} />
    </View>
  );
}
