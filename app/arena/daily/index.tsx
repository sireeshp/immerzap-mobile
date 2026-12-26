/** Daily engagement games. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Card, go, Loading, Problem, Screen } from '@/components/ui';
import { tr } from '@/i18n/tr';

export interface Engagement {
  engagementId: string; title: string; description: string; mechanic: string;
  config: {
    choices?: unknown[]; tasks?: unknown[]; items?: unknown[]; scale?: string[]; slots?: number;
    prices?: Record<string, number>; startingCash?: number;
  };
}

export default function DailyScreen() {
  const list = useQuery({ queryKey: ['engagement'], queryFn: () => api<{ items: Engagement[] }>('/engagement') });
  return (
    <Screen title={tr('Daily games')} list={{
      data: list.data?.items ?? [], key: e => e.engagementId,
      render: e => <Card title={e.title} detail={e.description} onPress={() => go(`/arena/daily/${encodeURIComponent(e.engagementId)}`)} />,
    }}>
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error} />
    </Screen>
  );
}
