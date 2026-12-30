/** Go live: who is live now, my own streams, whether I may stream, and the start button. Starting reuses the app's go-live screen (/live/go). */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Card, Chip, Button, Empty, go, Heading, Loading, Muted, Problem, Wrap } from '@/components/ui';
import { LiveActions } from '@/live/LiveActions';
import { useCanGoLive } from '@/live/api';
import { day } from '@/shop/api';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Stream {
  streamId: string; ownerName?: string | null; title: string; sport?: string | null; game?: string | null; status: string; visibility?: string;
  viewers: number; peakViewers: number; scheduledAt?: string | null; startedAt?: string | null; endedAt?: string | null; matchId?: string | null; thumbnailUrl?: string | null;
}
const TABS = ['Live now', 'My streams'] as const;
const meta = (s: Stream) => [s.ownerName, s.sport, s.game, s.status === 'live' ? `${s.viewers} ${tr('watching')}` : undefined].filter(Boolean).join(' · ');

function Now() {
  const q = useQuery({ queryKey: ['go-live-streams'], queryFn: () => api<{ items: Stream[] }>('/live/streams?status=live'), refetchInterval: 30_000, retry: false });
  return (
    <>
      <Problem error={q.error} />
      {q.isLoading ? <Loading /> : null}
      {q.data && !q.data.items.length ? <Empty>{tr('Nobody is live right now.')}</Empty> : null}
      {(q.data?.items ?? []).map(s => <Card key={s.streamId} image={s.thumbnailUrl} title={s.title} detail={meta(s)} />)}
      <Button secondary label={tr('OPEN THE LIVE TAB')} onPress={() => go('/live/now')} />
    </>
  );
}

function Mine() {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['go-live-mine'], queryFn: () => api<{ items: Stream[] }>('/live/streams/mine'), retry: false });
  const end = useMutation({ mutationFn: (id: string) => api(`/live/streams/${enc(id)}/end`, { method: 'POST' }), onSuccess: () => client.invalidateQueries({ queryKey: ['go-live-mine'] }) });
  return (
    <>
      <Problem error={q.error ?? end.error} />
      {q.isLoading ? <Loading /> : null}
      {q.data && !q.data.items.length ? <Empty>{tr('You have not streamed yet. Start one above.')}</Empty> : null}
      {(q.data?.items ?? []).map(s => (
        <Card key={s.streamId} image={s.thumbnailUrl} title={s.title}
          detail={[s.status, s.visibility === 'followers' ? tr('followers only') : undefined, `${tr('peak')} ${s.peakViewers}`, day(s.startedAt ?? s.scheduledAt ?? s.endedAt)].filter(Boolean).join(' · ')}>
          {s.status === 'live' || s.status === 'scheduled' ? <Button secondary label={tr('END STREAM')} busy={end.isPending && end.variables === s.streamId} onPress={() => end.mutate(s.streamId)} /> : null}
        </Card>
      ))}
    </>
  );
}

export default function GoLive({ matchId }: FeatureProps) {
  const can = useCanGoLive();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Live now');
  const ok = can.data?.canStream;
  return (
    <>
      <Muted>{tr('Stream a match, a game or your screen to your followers or to everyone. Viewers can chat while you play.')}</Muted>
      <Heading>{tr('Start a stream')}</Heading>
      {can.isLoading ? <Loading /> : null}
      <Problem error={can.error} />
      {ok === false ? (
        <Card title={tr('Not open to you yet')} detail={can.data?.reason || tr('Going live is for approved creators.')}>
          {can.data?.applicationStatus ? <Muted>{`${tr('Your application')}: ${tr(can.data.applicationStatus)}`}</Muted> : null}
          {can.data?.applyUrl ? <Button label={tr('APPLY TO BECOME A CREATOR')} onPress={() => go('/talent/creator')} /> : null}
        </Card>
      ) : null}
      {ok ? <Muted>{`${tr('You can have up to')} ${can.data?.maxOpen ?? 1} ${tr('streams open at once.')}`}</Muted> : null}
      {ok !== false ? <LiveActions matchId={matchId} /> : null}
      <Wrap>{TABS.map(t => <Chip key={t} label={tr(t)} on={tab === t} onPress={() => setTab(t)} />)}</Wrap>
      {tab === 'Live now' ? <Now /> : <Mine />}
    </>
  );
}
