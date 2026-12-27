/** An open room: who is here, voice and video, and chat. */
import { FeatureUpgrade } from '@/components/UpgradeCard';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api, ApiError } from '@/api/http';
import { PlayerName } from '@/components/PlayerName';
import { Button, Chip, Field, Heading, leave, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Windowed, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct } from '@/social/api';
import { Chat } from '@/social/Chat';
import { LiveCall, type Call } from '@/social/LiveCall';
import { tr } from '@/i18n/tr';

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
        <Muted>{tr('This room is private. Ask its host for the invite code.')}</Muted>
        <Field label={tr('Invite code')} value={code} onChangeText={setCode} autoCapitalize="characters" />
        {given ? <Muted>{tr('That code did not work.')}</Muted> : null}
        <Button label={tr('JOIN')} disabled={!code.trim() || code.trim() === given} onPress={() => setGiven(code.trim())} />
      </>
    );
  }

  return (
    <>
      <Problem error={joined.error ?? room.error ?? act.error} />
      <FeatureUpgrade feature="voice_call" />
      {joined.isLoading || room.isLoading ? <Loading /> : null}
      <Button label={tr('VOICE AND VIDEO')} busy={act.isPending} disabled={!joined.isSuccess}
        onPress={() => act.mutate(async () => setCall(await api<Call>(`${path}/livekit-token`, { method: 'POST' })))} />
      <Button secondary label={tr('LEAVE ROOM')} busy={act.isPending} onPress={() => act.mutate(() => api(`${path}/leave`, { method: 'POST' }).then(leave))} />
      {host && room.data?.is_public === false ? (
        <>
          {room.data.invite_code ? <Muted>{tr('Invite code:')} {room.data.invite_code}</Muted> : null}
          <Button secondary label={tr('NEW INVITE CODE')} busy={act.isPending} onPress={renew} />
        </>
      ) : null}
      <Heading>{tr('Here now')}</Heading>
      {room.data ? <Windowed items={room.data.participants} noun="people" render={p => (
        <Wrap key={p.user_id}>
          <PlayerName userId={p.user_id} name={p.display_name || 'Fan'} />
          {host && p.user_id !== user?.userId ? (
            <Chip label={tr('Remove')} onPress={() => act.mutate(() => api(`${path}/host/kick`, { body: { userId: p.user_id } }))} />
          ) : null}
        </Wrap>
      )} /> : null}
      <Heading>{tr('Chat')}</Heading>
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
      <SignedIn why={tr('Sign in to join this room.')}><Inside id={id} /></SignedIn>
    </Screen>
  );
}
