/** Your message threads, and starting a group with people you follow. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Chip, Field, go, Heading, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct } from '@/social/api';
import { newThread, type Thread } from '@/social/dm';

interface Person { userId: string; displayName?: string }

const openThread = (t: { id: string; name?: string | null }) => go(`/social/thread/${enc(t.id)}?name=${enc(t.name ?? '')}`);

function Messages() {
  const { user } = useSession();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const threads = useQuery({ queryKey: ['dms'], queryFn: () => api<{ items: Thread[] }>('/dms'), refetchInterval: 10_000 });
  const following = useQuery({ queryKey: ['following', user?.userId], queryFn: () => api<{ items: Person[] }>(`/users/${enc(user!.userId)}/following`) });
  const act = useAct('dms');
  useLeaveIfDisabled(threads.error);

  return (
    <>
      <Problem error={threads.error ?? act.error} />
      {threads.isLoading ? <Loading /> : null}
      {threads.data && !threads.data.items.length ? <Muted>No messages yet. Open someone’s profile to write to them.</Muted> : null}
      {threads.data?.items.map(t => <Card key={t.id} icon="mail" title={t.name || 'Group'} onPress={() => openThread(t)} />)}

      <Heading>New group</Heading>
      {following.data && !following.data.items.length ? <Muted>Follow people first, then you can add them to a group.</Muted> : null}
      <Wrap>
        {following.data?.items.map(p => (
          <Chip key={p.userId} label={p.displayName ?? 'Fan'} on={picked.includes(p.userId)}
            onPress={() => setPicked(ids => (ids.includes(p.userId) ? ids.filter(i => i !== p.userId) : [...ids, p.userId]))} />
        ))}
      </Wrap>
      {picked.length ? (
        <>
          <Field label="Group name" value={name} onChangeText={setName} maxLength={60} />
          <Button label="CREATE GROUP" busy={act.isPending} disabled={!name.trim()}
            onPress={() => act.mutate(() => newThread(picked, name.trim()).then(t => { setPicked([]); setName(''); openThread(t); }))} />
        </>
      ) : null}
    </>
  );
}

export default function MessagesScreen() {
  return (
    <Screen title="Messages">
      <SignedIn why="Sign in to read and send messages."><Messages /></SignedIn>
    </Screen>
  );
}
