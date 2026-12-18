/** Free TV channels. Open to guests. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Card, go, Loading, Problem, Screen, useLeaveIfDisabled, Empty } from '@/components/ui';
import type { Channel } from '@/tv/api';

export default function TvScreen() {
  const channels = useQuery({ queryKey: ['tv'], queryFn: () => api<{ items: Channel[] }>('/fast/channels') });
  useLeaveIfDisabled(channels.error);

  return (
    <Screen title="TV channels">
      {channels.isLoading ? <Loading /> : null}
      <Problem error={channels.error} />
      {channels.data && !channels.data.items.length ? <Empty>No channels are on right now.</Empty> : null}
      {channels.data?.items.map(c => (
        <Card key={c.channelId} icon="live-tv" title={c.title} onPress={() => go(`/tv/${encodeURIComponent(c.channelId)}`)} />
      ))}
    </Screen>
  );
}
