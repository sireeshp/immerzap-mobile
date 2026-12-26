/** A community: join or leave, and its channels. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Chip, Heading, Muted, Problem, requireSignIn, Screen, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct } from '@/social/api';
import { Chat } from '@/social/Chat';
import type { Community } from '../communities';
import { tr } from '@/i18n/tr';

export default function CommunityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { signedIn } = useSession();
  const [done, setDone] = useState('');
  const community = useQuery({ queryKey: ['community', id], queryFn: () => api<Community>(`/communities/${enc(id)}`) });
  const channels = useQuery({ queryKey: ['channels', id], queryFn: () => api<{ items: { id: string; name: string; main: boolean }[] }>(`/communities/${enc(id)}/channels`) });
  const [picked, setPicked] = useState('');
  const list = channels.data?.items ?? [];
  // A server without the list still has the main channel, named by the community's id.
  const channel = picked || (list.find(c => c.main) ?? list[0])?.id || (channels.isLoading ? '' : id);
  const act = useAct();
  useLeaveIfDisabled(community.error);
  const membership = (action: 'join' | 'leave') =>
    requireSignIn(signedIn) && act.mutate(() =>
      api(`/communities/${enc(id)}/${action}`, { method: 'POST' }).then(() => setDone(action === 'join' ? 'You joined.' : 'You left.')));

  return (
    <Screen title={community.data?.name ?? 'Community'}>
      <Problem error={community.error ?? act.error} />
      {community.data?.description ? <Muted>{community.data.description}</Muted> : null}
      <Button label={tr('JOIN')} busy={act.isPending} onPress={() => membership('join')} />
      <Button secondary label={tr('LEAVE')} busy={act.isPending} onPress={() => membership('leave')} />
      {done ? <Muted>{done}</Muted> : null}
      <Heading>{list.length > 1 ? 'Channels' : 'Channel'}</Heading>
      {list.length > 1 ? <Wrap>{list.map(c => <Chip key={c.id} label={c.name} on={c.id === channel} onPress={() => setPicked(c.id)} />)}</Wrap> : null}
      {channel ? <Chat key={channel} path={`/channels/${enc(channel)}/messages`} /> : null}
    </Screen>
  );
}
