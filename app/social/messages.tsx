/** Your message threads, and starting a new one with anyone you can find. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Chip, Field, go, Heading, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct, usePages } from '@/social/api';
import { newThread, threadWith, type Thread } from '@/social/dm';
import { PeoplePicker, personName, type Person } from '@/social/PeoplePicker';

const openThread = (t: { id: string; name?: string | null }) => go(`/social/thread/${enc(t.id)}?name=${enc(t.name ?? '')}`);

function Messages() {
  const { user } = useSession();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<Person[]>([]);
  const threads = usePages<Thread>(['dms'], '/dms', 'items', true, 10_000);
  const toggle = (p: Person) => setPicked(all => (all.some(x => x.userId === p.userId) ? all.filter(x => x.userId !== p.userId) : [...all, p]));
  const ids = picked.map(p => p.userId);
  const following = useQuery({ queryKey: ['following', user?.userId], queryFn: () => api<{ items: Person[] }>(`/users/${enc(user!.userId)}/following`) });
  const act = useAct('dms');
  useLeaveIfDisabled(threads.error);

  return (
    <>
      <Problem error={threads.error ?? act.error} />
      {threads.isLoading ? <Loading /> : null}
      {threads.data && !threads.items.length ? <Muted>No messages yet. Find someone below to write to them.</Muted> : null}
      {threads.items.map(t => <Card key={t.id} icon="mail" title={t.name || 'Group'} onPress={() => openThread(t)} />)}

      {threads.hasNextPage ? <Button secondary label="OLDER" busy={threads.isFetchingNextPage} onPress={() => threads.fetchNextPage()} /> : null}

      <Heading>New message</Heading>
      <PeoplePicker label="Find people" picked={ids} onPick={toggle} />
      {following.data?.items.length ? <Muted>People you follow</Muted> : null}
      <Wrap>
        {following.data?.items.map(p => <Chip key={p.userId} label={personName(p)} on={ids.includes(p.userId)} onPress={() => toggle(p)} />)}
      </Wrap>
      {picked.length ? <Muted>To {picked.map(personName).join(', ')}</Muted> : null}
      {picked.length === 1 ? (
        <Button label="MESSAGE" busy={act.isPending}
          onPress={() => act.mutate(() => threadWith(picked[0].userId, personName(picked[0])).then(id => { setPicked([]); openThread({ id, name: personName(picked[0]) }); }))} />
      ) : null}
      {picked.length > 1 ? (
        <>
          <Field label="Group name" value={name} onChangeText={setName} maxLength={60} />
          <Button label="CREATE GROUP" busy={act.isPending} disabled={!name.trim()}
            onPress={() => act.mutate(() => newThread(ids, name.trim()).then(t => { setPicked([]); setName(''); openThread(t); }))} />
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
