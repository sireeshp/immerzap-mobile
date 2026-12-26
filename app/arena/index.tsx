/** Arena: contests to enter, with tournaments and daily games. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Card, go, Heading, Loading, Problem, Screen } from '@/components/ui';
import { tr } from '@/i18n/tr';

export interface Input {
  id: string; type: string; label: string; required?: boolean; placeholder?: string;
  options?: { value: string; label: string }[]; default?: string;
}
export interface Engine {
  engineId: string; engineType: string; title: string; description: string; status?: string; currency?: string;
  entry_fee_minor?: number; prize_pool_minor?: number; round_id?: string; closes_at?: string; input_fields?: Input[];
}
export const useEngines = () =>
  useQuery({ queryKey: ['arena'], queryFn: () => api<{ items: Engine[] }>('/play/all') });

export default function ArenaScreen() {
  const engines = useEngines();
  return (
    <Screen title={tr('Arena')} list={{
      data: engines.data?.items ?? [], key: e => e.engineId,
      render: e => <Card title={e.title} detail={e.description} onPress={() => go(`/arena/${encodeURIComponent(e.engineType)}/${encodeURIComponent(e.engineId)}`)} />,
    }}>
      <Card icon="account-tree" title={tr('Tournaments')} detail={tr('Knockout brackets run by the community')} onPress={() => go('/arena/tournaments')} />
      <Card icon="today" title={tr('Daily games')} detail={tr('Votes, streaks and daily tasks')} onPress={() => go('/arena/daily')} />
      <Heading>{tr('Contests')}</Heading>
      {engines.isLoading ? <Loading /> : null}
      <Problem error={engines.error} />
    </Screen>
  );
}
