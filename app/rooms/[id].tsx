/** An open room: who is here, voice and video, and chat. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api, ApiError } from '@/api/http';
import { PlayerName } from '@/components/PlayerName';
import { Button, Chip, Field, Heading, leave, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct } from '@/social/api';
import { Chat } from '@/social/Chat';
import { LiveCall, type Call } from '@/social/LiveCall';

interface Room { name: string; host_id: string; is_public?: boolean; invite_code?: string; participants: { user_id: string; display_name?: string }[] }

function Inside({ id }: { id: string }) {
  const { user } = useSession();
  const [call, setCall] = useState<Call | null>(null);
  const [code, setCode] = useState('');
  const [given, setGiven] = useState('');
  const path = `/rooms/${enc(id)}`;
  // Joining twice is harmless, and it adds you to the list shown below.
  const joined = useQuery({ queryKey: ['room-join', id, given], queryFn: () => api(`${path}/join`, { method: 'POST', body: given ? { inviteCode: given } : undefined }), gcTime: 0, retry: false });
  const locked = joined.error instanceof ApiError && joined.error.detail === 'invite_required';
  const room = useQuery({ queryKey: ['room', id], queryFn: () => api<Room>(path), enabled: joined.isSuccess, refetchInterval: 8000 });
  const act = useAct('room', 'rooms');
  useLeaveIfDisabled(joined.error);
  const host = room.data?.host_id === user?.userId;
  const renew = () => act.mutate(() => api(`${path}/invite-code`, { method: 'POST' }));

  if (locked) {
    return (
      <>
        <Muted>This room is private. Ask its host for the invite code.</Muted>
        <Field label="Invite code" value={code} onChangeText={setCode} autoCapitalize="characters" />
        {given ? <Muted>That code did not work.</Muted> : null}
        <Button label="JOIN" disabled={!code.trim() || code.trim() === given} onPress={() => setGiven(code.trim())} />
      </>
    );
  }

  return (
    <>
      <Problem error={joined.error ?? room.error ?? act.error} />
      {joined.isLoading || room.isLoading ? <Loading /> : null}
      <Button label="VOICE AND VIDEO" busy={act.isPending} disabled={!joined.isSuccess}
        onPress={() => act.mutate(async () => setCall(await api<Call>(`${path}/livekit-token`, { method: 'POST' })))} />
      <Button secondary label="LEAVE ROOM" busy={act.isPending} onPress={() => act.mutate(() => api(`${path}/leave`, { method: 'POST' }).then(leave))} />
      {host && room.data?.is_public === false ? (
        <>
          {room.data.invite_code ? <Muted>Invite code: {room.data.invite_code}</Muted> : null}
          <Button secondary label="NEW INVITE CODE" busy={act.isPending} onPress={renew} />
        </>
      ) : null}
      <Heading>Here now</Heading>
      {room.data?.participants.map(p => (
        <Wrap key={p.user_id}>
          <PlayerName userId={p.user_id} name={p.display_name || 'Fan'} />
          {host && p.user_id !== user?.userId ? (
            <Chip label="Remove" onPress={() => act.mutate(() => api(`${path}/host/kick`, { body: { userId: p.user_id } }))} />
          ) : null}
        </Wrap>
      ))}
      <Heading>Chat</Heading>
      <Chat path={`${path}/messages`} />
      <LiveCall call={call} onClose={() => setCall(null)} />
    </>
  );
}

export default function RoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const room = useQuery({ queryKey: ['room', id], queryFn: () => api<Room>(`/rooms/${enc(id)}`), retry: false });
  return (
    <Screen title={room.data?.name ?? 'Room'}>
      <SignedIn why="Sign in to join this room."><Inside id={id} /></SignedIn>
    </Screen>
  );
}
