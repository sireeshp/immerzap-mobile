/** Director's Cut: the best predictors in a fan room take turns choosing the camera angle everyone sees, and can pop a quick prediction over the pitch. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Chip, go, Heading, Loading, Muted, Problem, Wrap } from '@/components/ui';
import { showInSheet } from '@/match/sheetOpener';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import { AiRoomList } from './ai_rooms';
import { humanize, NeedMatch } from './_shared';
import type { FeatureProps } from './registry';

interface Who { userId: string; displayName?: string | null }
interface Seat {
  roomId: string; director: (Who & { secondsLeft: number }) | null; angles: string[]; prompts: string[]; promptList?: { promptId: string; text: string }[];
  you: { isDirector: boolean; canClaim: boolean; eligible: boolean; rank: number | null; muted: boolean; isHost: boolean };
  rules: { topN: number; minCorrect: number; termSeconds: number };
  last: { seq: number; by?: Who; angle: string }[];
}

function Seat_({ roomId }: { roomId: string }) {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['director', roomId], retry: false, refetchInterval: 4000, queryFn: () => api<Seat>(`/director/${enc(roomId)}`) });
  const done = () => client.invalidateQueries({ queryKey: ['director', roomId] });
  const act = useMutation({ mutationFn: (v: { path: string; body?: object }) => api(`/director/${enc(roomId)}/${v.path}`, { body: v.body ?? {} }), onSuccess: done });
  const [sent, setSent] = useState<string>();
  if (q.isLoading) return <Loading />;
  const s = q.data;
  if (!s) return <Problem error={q.error} />;
  const me = s.you;
  const post = (path: string, body?: object, tag?: string) => { setSent(tag); act.mutate({ path, body }); };
  return (
    <View style={{ gap: spacing.s }}>
      <Card title={s.director ? `${tr('Directing now')}: ${s.director.displayName ?? tr('A fan')}${me.isDirector ? ` (${tr('you')})` : ''}` : tr('The seat is empty')}
        detail={s.director ? `${s.director.secondsLeft}s ${tr('left in this turn')}` : me.canClaim ? tr('You are one of the top predictors in this room, so you can take it.') : undefined}>
        <Muted>{`${tr('The seat is for the top')} ${s.rules.topN} ${tr('predictors in the room')}${s.rules.minCorrect ? `, ${tr('with at least')} ${s.rules.minCorrect} ${tr('right pick')}` : ''}. ${tr('A turn lasts')} ${Math.round(s.rules.termSeconds / 60)} ${tr('min')}.`}</Muted>
        {!me.eligible && !me.isDirector ? <Muted>{me.rank ? `${tr('You are ranked')} ${me.rank} ${tr('in this room. Get more picks right to climb.')}` : tr('Make picks in this room to get ranked.')}</Muted> : null}
        {me.muted ? <Muted>{tr('The host has paused you from directing.')}</Muted> : null}
        {!s.director && me.canClaim ? <Button label={tr('TAKE THE DIRECTOR SEAT')} busy={act.isPending} onPress={() => post('claim')} /> : null}
        {me.isDirector ? <Button secondary label={tr('HAND THE SEAT ON')} busy={act.isPending} onPress={() => post('release')} /> : null}
      </Card>
      {me.isDirector ? (
        <>
          <Heading>{tr('Choose the camera')}</Heading>
          <Wrap>{s.angles.map(a => <Chip key={a} label={tr(humanize(a))} on={s.last[0]?.angle === a} onPress={() => post('command', { angle: a }, a)} />)}</Wrap>
        </>
      ) : null}
      {me.isDirector || me.isHost ? (
        <>
          <Heading>{tr('Pop a question over the pitch')}</Heading>
          <Wrap>{(s.promptList?.length ? s.promptList : s.prompts.map(p => ({ promptId: p, text: humanize(p) }))).map(p => <Chip key={p.promptId} label={p.text} onPress={() => post('prompt', { promptId: p.promptId }, p.text)} />)}</Wrap>
        </>
      ) : null}
      {sent && act.isSuccess ? <Muted>{`${tr('Sent to the room')}: ${/[ ?]/.test(sent) ? sent : tr(humanize(sent))}`}</Muted> : null}
      <Problem error={act.error} />
      {s.last.length ? (
        <>
          <Heading>{tr('Recent camera changes')}</Heading>
          {s.last.map(c => <Muted key={c.seq}>{`${c.by?.displayName ?? tr('A fan')} · ${tr(humanize(c.angle))}`}</Muted>)}
        </>
      ) : <Muted>{tr('Nobody has changed the camera yet.')}</Muted>}
    </View>
  );
}

export default function Director({ matchId }: FeatureProps) {
  const { signedIn } = useSession();
  const rooms = useQuery({ queryKey: ['director', 'rooms', matchId], enabled: signedIn && !!matchId, retry: false, queryFn: () => api<{ items: { roomId: string; name: string; status?: string; matchId?: string }[] }>(`/director/match/${enc(matchId!)}/rooms`) });
  const [pick, setPick] = useState<string>();
  if (!matchId) return <NeedMatch />;
  if (rooms.isLoading) return <Loading />;
  const here = (rooms.data?.items ?? []).filter(r => r.status !== 'closed');
  const room = pick ?? here[0]?.roomId;
  return (
    <View style={{ gap: spacing.s }}>
      <Muted>{tr('Inside a fan room, the best predictors take turns as director. The director picks the camera angle for the whole room and can pop up a quick question. Everyone in the room gets the director\u2019s choice.')}</Muted>
      {!here.length ? (
        <>
          <Heading>{tr('Join a room on this match first')}</Heading>
          <Muted>{tr('The seat lives inside a fan room. Join one of the AI rooms below, or start your own room.')}</Muted>
          <AiRoomList matchId={matchId} onJoined={() => rooms.refetch()} />
          <Button secondary label={tr('START MY OWN ROOM')} onPress={() => { const p = `/fanroom/new?matchId=${enc(matchId)}`; if (!showInSheet(p)) go(p); }} />
        </>
      ) : (
        <>
          {here.length > 1 ? <Wrap>{here.map(r => <Chip key={r.roomId} label={r.name} on={room === r.roomId} onPress={() => setPick(r.roomId)} />)}</Wrap> : <Muted>{`${tr('Room')}: ${here[0].name}`}</Muted>}
          {room ? <Seat_ roomId={room} /> : null}
        </>
      )}
    </View>
  );
}
