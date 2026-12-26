/** Free TV channels. Open to guests. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Card, go, Loading, Problem, Screen, useLeaveIfDisabled, Empty } from '@/components/ui';
import type { Channel } from '@/tv/api';
import { tr } from '@/i18n/tr';

export default function TvScreen() {
  const channels = useQuery({ queryKey: ['tv'], queryFn: () => api<{ items: Channel[] }>('/fast/channels') });
  useLeaveIfDisabled(channels.error);

  return (
    <Screen
      title={tr('TV channels')}
      list={{
        data: channels.data?.items ?? [],
        key: c => c.channelId,
        render: c => <Card icon="live-tv" title={c.title} onPress={() => go(`/tv/${encodeURIComponent(c.channelId)}`)} />,
      }}
    >
      {channels.isLoading ? <Loading /> : null}
      <Problem error={channels.error} />
      {channels.data && !channels.data.items.length ? <Empty>{tr('No channels are on right now.')}</Empty> : null}
    </Screen>
  );
}
