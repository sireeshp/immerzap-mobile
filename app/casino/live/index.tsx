/** The shared tables: everyone at one sees the same round. */
import { useQuery } from '@tanstack/react-query';
import { AccessNotice } from '@/api/access';
import { api } from '@/api/http';
import { Card, go, Loading, Muted, Problem, Screen, useLeaveIfDisabled } from '@/components/ui';
import type { LiveTable } from '@/casino/bets';
import { tr } from '@/i18n/tr';

export default function LiveTablesScreen() {
  const tables = useQuery({ queryKey: ['live-tables'], queryFn: () => api<{ items: LiveTable[] }>('/casino/tables') });
  useLeaveIfDisabled(tables.error);
  return (
    <Screen title={tr('Live tables')} chips>
      <Muted>{tr('You need to be a verified adult to play.')}</Muted>
      <AccessNotice feature="casino" />
      {tables.isLoading ? <Loading /> : null}
      <Problem error={tables.error} />
      {tables.data?.items.map(t => (
        <Card key={t.tableId} title={t.name} detail={t.gameId === 'crash' ? 'Cash out before it stops' : 'A new round every 30 seconds'}
          onPress={() => go(`/casino/live/${encodeURIComponent(t.tableId)}`)} />
      ))}
    </Screen>
  );
}
