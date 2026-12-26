/** Communities to browse. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Card, Field, go, Loading, Problem, Screen, useLeaveIfDisabled, Empty } from '@/components/ui';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';

export interface Community { id: string; name?: string; description?: string }

export default function CommunitiesScreen() {
  const [q, setQ] = useState('');
  const list = useQuery({ queryKey: ['communities', q], queryFn: () => api<{ communities: Community[] }>(`/communities?q=${enc(q.trim())}`) });
  useLeaveIfDisabled(list.error);

  return (
    <Screen title={tr('Communities')} list={{
      data: list.data?.communities ?? [],
      key: c => c.id,
      render: c => <Card icon="forum" title={c.name ?? 'Community'} detail={c.description} onPress={() => go(`/social/community/${enc(c.id)}`)} />,
      empty: list.data ? <Empty>{tr('No communities yet.')}</Empty> : null,
    }}>
      <Field value={q} onChangeText={setQ} placeholder={tr('Search by name')} />
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error} />
    </Screen>
  );
}
