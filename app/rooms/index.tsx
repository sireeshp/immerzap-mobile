/** Live sessions (hangouts, pods, star sessions, concerts) and open watch rooms. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useFeatures } from '@/api/client';
import { api } from '@/api/http';
import { Button, Card, Chip, Field, go, Heading, Loading, Problem, requireSignIn, Screen, Wrap, Empty } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct, when } from '@/social/api';

export interface LiveSession {
  id: string; hostId: string; kind: string; title: string; contentId?: string | null; scheduledAt?: string | null;
  tierRequired?: string | null; eventId?: string | null; maxParticipants: number; participantCount: number;
  private: boolean; brand?: { name: string } | null; status: string; inviteCode?: string | null;
}
interface Room { id: string; name: string; participant_count?: number }

export const KIND_NAMES: Record<string, string> = {
  hangout: 'VIP hangout', vip_pod: 'VIP pod', pod: 'Group pod', star_session: 'Star session', concert: 'Concert',
  party: 'Watch party', diaspora: 'Community watch', rerun: 'Rerun',
};
export const openSession = (id: string, invite?: string | null) => go(`/rooms/session/${enc(id)}${invite ? `?invite=${enc(invite)}` : ''}`);

function OpenRooms() {
  const { signedIn } = useSession();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const rooms = useQuery({ queryKey: ['rooms'], queryFn: () => api<{ items: Room[] }>('/rooms') });
  const act = useAct('rooms');
  return (
    <>
      <Heading>Open rooms</Heading>
      <Problem error={rooms.error ?? act.error} />
      {rooms.data && !rooms.data.items.length ? <Empty>No open rooms.</Empty> : null}
      {rooms.data?.items.map(r => (
        <Card key={r.id} icon="chat" title={r.name} detail={`${r.participant_count ?? 0} here`} onPress={() => go(`/rooms/${enc(r.id)}`)} />
      ))}
      <Field label="Code for a private room" value={code} onChangeText={setCode} autoCapitalize="characters" />
      <Button secondary label="JOIN WITH CODE" busy={act.isPending} disabled={!code.trim()}
        onPress={() => requireSignIn(signedIn) && act.mutate(async () => {
          const room = await api<Room>('/rooms/join-by-code', { body: { inviteCode: code.trim() } });
          setCode('');
          go(`/rooms/${enc(room.id)}`);
        })} />
      <Field label="New room" value={name} onChangeText={setName} maxLength={60} placeholder="Room name" />
      <Button secondary label="CREATE ROOM" busy={act.isPending} disabled={!name.trim()}
        onPress={() => requireSignIn(signedIn) && act.mutate(async () => {
          const room = await api<Room>('/rooms', { body: { name: name.trim() } });
          setName('');
          go(`/rooms/${enc(room.id)}`);
        })} />
    </>
  );
}

export default function RoomsScreen() {
  const { signedIn } = useSession();
  const features = useFeatures();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState('hangout');
  const [invite, setInvite] = useState('');
  const sessions = useQuery({ queryKey: ['cowatch'], queryFn: () => api<{ items: LiveSession[] }>('/cowatch') });
  const act = useAct('cowatch');
  const [inviteId, inviteCode] = invite.trim().split(':');

  return (
    <Screen title="Live rooms">
      <Heading>Live and coming up</Heading>
      {sessions.isLoading ? <Loading /> : null}
      <Problem error={sessions.error ?? act.error} />
      {sessions.data && !sessions.data.items.length ? <Empty screenId="screen_cowatch">Nothing on right now.</Empty> : null}
      {sessions.data?.items.map(s => (
        <Card key={s.id} icon="groups" title={s.title}
          detail={[KIND_NAMES[s.kind] ?? s.kind, s.scheduledAt ? when(s.scheduledAt) : s.status, `${s.participantCount}/${s.maxParticipants}`].join(' · ')}
          onPress={() => openSession(s.id)} />
      ))}

      <Field label="Have a private invite? Paste it" value={invite} onChangeText={setInvite} autoCapitalize="none" />
      <Button secondary label="OPEN INVITE" disabled={!inviteId} onPress={() => openSession(inviteId, inviteCode)} />

      <Heading>Start your own</Heading>
      <Wrap>
        {['hangout', 'vip_pod', 'pod', 'star_session', 'concert'].map(k => <Chip key={k} label={KIND_NAMES[k]} on={kind === k} onPress={() => setKind(k)} />)}
      </Wrap>
      <Field label={kind === 'pod' ? 'Group or brand name' : 'Title'} value={title} onChangeText={setTitle} maxLength={60} />
      <Button label="START" busy={act.isPending} disabled={!title.trim()}
        onPress={() => requireSignIn(signedIn) && act.mutate(async () => {
          const name = title.trim();
          const made = await api<LiveSession>('/cowatch', { body: { kind, title: name, ...(kind === 'pod' ? { brand: { name } } : {}) } });
          setTitle('');
          openSession(made.id, made.inviteCode);
        })} />

      {features.watch_rooms !== false ? <OpenRooms /> : null}
    </Screen>
  );
}
