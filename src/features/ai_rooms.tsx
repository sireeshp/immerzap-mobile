/** AI rooms: public watch-along rooms hosted by an AI (Nova for the score and big moments, Quant for the numbers). Join one and chat, pick and cheer along. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, go, Loading, Muted, Problem, requireSignIn } from '@/components/ui';
import { useMyRooms } from '@/share/fanroom';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import { NeedMatch, useMatchPlay, whenText, type AiRoomRow } from './_shared';
import type { FeatureProps } from './registry';

/** The AI rooms of one match with a Join / Open button each. Also used by the Director screen when you are in no room yet. */
export function AiRoomList({ matchId, onJoined }: { matchId: string; onJoined?: (roomId: string) => void }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const play = useMatchPlay(matchId);
  const mine = useMyRooms(signedIn);
  const joined = new Set((mine.data ?? []).map(r => r.roomId));
  const join = useMutation({
    mutationFn: async (r: AiRoomRow) => { if (!joined.has(r.roomId)) await api(`/fanrooms/${enc(r.roomId)}/join`, { method: 'POST' }); return r.roomId; },
    onSuccess: id => { client.invalidateQueries({ queryKey: ['fanroom', 'mine'] }); client.invalidateQueries({ queryKey: ['feature', 'play', matchId] }); if (onJoined) onJoined(id); else go(`/fanroom/${enc(id)}`); },
  });
  if (play.isLoading) return <Loading />;
  const rooms = play.data?.aiRooms ?? [];
  if (!rooms.length) {
    return (
      <Muted>{`${tr('No AI room is open on this match right now.')} ${whenText(play.data?.guide?.phase, {
        before: 'They open about 6 hours before the start. Come back then.', during: 'The rooms for this match have not opened. Pull to refresh in a moment.', after: 'The rooms close half an hour after the match ends.' })}`}</Muted>
    );
  }
  return (
    <View style={{ gap: spacing.s }}>
      {rooms.map(r => (
        <Card key={r.roomId} title={`${r.name ?? tr('AI room')}`} detail={[tr('AI host'), r.members != null ? `${r.members}${r.maxMembers ? ` / ${r.maxMembers}` : ''} ${tr('in the room')}` : null].filter(Boolean).join(' · ')}>
          {r.tagline ? <Muted>{r.tagline}</Muted> : null}
          <Button label={joined.has(r.roomId) ? tr('OPEN THE ROOM') : tr('JOIN THE ROOM')} busy={join.isPending && join.variables?.roomId === r.roomId} onPress={() => { if (requireSignIn(signedIn)) join.mutate(r); }} />
        </Card>
      ))}
      <Problem error={join.error} />
    </View>
  );
}

export default function AiRooms({ matchId }: FeatureProps) {
  if (!matchId) return <NeedMatch />;
  return (
    <View style={{ gap: spacing.s }}>
      <Muted>{tr('Nobody to watch with? Every match gets rooms run by an AI host, so you can join straight away. Nova follows the score and the big moments. Quant reads out what the numbers say. The lines are written from live match data, and the AI badge is always shown.')}</Muted>
      <AiRoomList matchId={matchId} />
    </View>
  );
}
