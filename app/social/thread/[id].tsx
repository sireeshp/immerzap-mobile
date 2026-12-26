/** One message thread. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Chip, Heading, leave, Muted, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct } from '@/social/api';
import { Chat } from '@/social/Chat';
import { PeoplePicker } from '@/social/PeoplePicker';
import { tr } from '@/i18n/tr';

function ThreadActions({ id }: { id: string }) {
  const { user } = useSession();
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState('');
  const following = useQuery({
    queryKey: ['following', user?.userId],
    queryFn: () => api<{ items: { userId: string; displayName?: string }[] }>(`/users/${enc(user!.userId)}/following`),
    enabled: adding,
  });
  const act = useAct('dms');
  const path = `/dms/${enc(id)}`;
  const add = (userId: string) =>
    act.mutate(() => api(`${path}/members/${enc(userId)}`, { method: 'POST' }).then(() => { setAdding(false); setNote('Added.'); }));

  return (
    <>
      <Heading>{tr('This conversation')}</Heading>
      <Wrap>
        <Chip label={tr('Add someone')} on={adding} onPress={() => setAdding(!adding)} />
        <Chip label={tr('Mute')} onPress={() => act.mutate(() => api(`${path}/mute`, { method: 'POST' }).then(() => setNote('Muted.')))} />
        <Chip label={tr('Unmute')} onPress={() => act.mutate(() => api(`${path}/unmute`, { method: 'POST' }).then(() => setNote('Unmuted.')))} />
      </Wrap>
      {adding ? (
        <>
          <Wrap>{following.data?.items.map(p => <Chip key={p.userId} label={p.displayName ?? 'Fan'} onPress={() => add(p.userId)} />)}</Wrap>
          <PeoplePicker label={tr('Or find someone')} onPick={p => add(p.userId)} />
        </>
      ) : null}
      {note ? <Muted>{note}</Muted> : null}
      <Problem error={act.error} />
      {/* By user id: the server's `members/me` route is never reached. */}
      <Button secondary label={tr('LEAVE CONVERSATION')} busy={act.isPending}
        onPress={() => act.mutate(() => api(`${path}/members/${enc(user!.userId)}`, { method: 'DELETE' }).then(leave))} />
    </>
  );
}

export default function ThreadScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  return (
    <Screen title={name || 'Messages'}>
      <SignedIn why={tr('Sign in to read your messages.')}>
        <Chat path={`/dms/${enc(id)}/messages`} />
        <ThreadActions id={id} />
      </SignedIn>
    </Screen>
  );
}
