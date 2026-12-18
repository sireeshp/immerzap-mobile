/** An open room: who is here, voice and video, and chat. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api } from '@/api/http';
import { PlayerName } from '@/components/PlayerName';
import { Button, Chip, Heading, leave, Loading, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct } from '@/social/api';
import { Chat } from '@/social/Chat';
import { LiveCall, type Call } from '@/social/LiveCall';

interface Room { name: string; host_id: string; participants: { user_id: string; display_name?: string }[] }

function Inside({ id }: { id: string }) {
  const { user } = useSession();
  const [call, setCall] = useState<Call | null>(null);
  const path = `/rooms/${enc(id)}`;
  // Joining twice is harmless, and it adds you to the list shown below.
  const joined = useQuery({ queryKey: ['room-join', id], queryFn: () => api(`${path}/join`, { method: 'POST' }), gcTime: 0 });
  const room = useQuery({ queryKey: ['room', id], queryFn: () => api<Room>(path), enabled: joined.isSuccess, refetchInterval: 8000 });
  const act = useAct('room', 'rooms');
  useLeaveIfDisabled(joined.error);
  const host = room.data?.host_id === user?.userId;

  return (
    <>
      <Problem error={joined.error ?? room.error ?? act.error} />
      {joined.isLoading || room.isLoading ? <Loading /> : null}
      <Button label="VOICE AND VIDEO" busy={act.isPending} disabled={!joined.isSuccess}
        onPress={() => act.mutate(async () => setCall(await api<Call>(`${path}/livekit-token`, { method: 'POST' })))} />
      <Button secondary label="LEAVE ROOM" busy={act.isPending} onPress={() => act.mutate(() => api(`${path}/leave`, { method: 'POST' }).then(leave))} />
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
