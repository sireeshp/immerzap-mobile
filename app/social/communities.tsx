/** Communities to browse. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Card, Field, go, Loading, Problem, Screen, useLeaveIfDisabled, Empty } from '@/components/ui';
import { enc } from '@/social/api';

export interface Community { id: string; name?: string; description?: string }

export default function CommunitiesScreen() {
  const [q, setQ] = useState('');
  const list = useQuery({ queryKey: ['communities', q], queryFn: () => api<{ communities: Community[] }>(`/communities?q=${enc(q.trim())}`) });
  useLeaveIfDisabled(list.error);

  return (
    <Screen title="Communities">
      <Field value={q} onChangeText={setQ} placeholder="Search by name" />
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error} />
      {list.data && !list.data.communities.length ? <Empty>No communities yet.</Empty> : null}
      {list.data?.communities.map(c => (
        <Card key={c.id} icon="forum" title={c.name ?? 'Community'} detail={c.description} onPress={() => go(`/social/community/${enc(c.id)}`)} />
      ))}
    </Screen>
  );
}
