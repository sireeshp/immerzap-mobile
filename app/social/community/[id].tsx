/** A community: join or leave, and its channel. The server lists no channels, so the community id is the channel. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Heading, Muted, Problem, requireSignIn, Screen, useLeaveIfDisabled } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct } from '@/social/api';
import { Chat } from '@/social/Chat';
import type { Community } from '../communities';

export default function CommunityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { signedIn } = useSession();
  const [done, setDone] = useState('');
  const community = useQuery({ queryKey: ['community', id], queryFn: () => api<Community>(`/communities/${enc(id)}`) });
  const act = useAct();
  useLeaveIfDisabled(community.error);
  const membership = (action: 'join' | 'leave') =>
    requireSignIn(signedIn) && act.mutate(() =>
      api(`/communities/${enc(id)}/${action}`, { method: 'POST' }).then(() => setDone(action === 'join' ? 'You joined.' : 'You left.')));

  return (
    <Screen title={community.data?.name ?? 'Community'}>
      <Problem error={community.error ?? act.error} />
      {community.data?.description ? <Muted>{community.data.description}</Muted> : null}
      <Button label="JOIN" busy={act.isPending} onPress={() => membership('join')} />
      <Button secondary label="LEAVE" busy={act.isPending} onPress={() => membership('leave')} />
      {done ? <Muted>{done}</Muted> : null}
      <Heading>Channel</Heading>
      <Chat path={`/channels/${enc(id)}/messages`} />
    </Screen>
  );
}
