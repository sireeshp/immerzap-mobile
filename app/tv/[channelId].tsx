/** One channel: joins the programme part way through, like television, and follows the schedule. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { api } from '@/api/http';
import { Body, Card, Heading, Loading, Muted, Problem, Screen, useLeaveIfDisabled } from '@/components/ui';
import { PlayerHost } from '@/player/PlayerHost';
import { channelPath, clock, type Channel, type Now, type Programme } from '@/tv/api';
import { tr } from '@/i18n/tr';

export default function ChannelScreen() {
  const { channelId } = useLocalSearchParams<{ channelId: string }>();
  const channels = useQuery({ queryKey: ['tv'], queryFn: () => api<{ items: Channel[] }>('/fast/channels') });
  const now = useQuery({
    queryKey: ['tv', channelId, 'now'],
    queryFn: () => api<Now>(`${channelPath(channelId)}/now`),
    // An old answer would join at the wrong place.
    gcTime: 0,
    staleTime: 0,
    // Ask again when this programme is due to end.
    refetchInterval: q => {
      const d = q.state.data;
      return d ? Math.max(2, d.item.durationSeconds - d.offsetSeconds + 1) * 1000 : false;
    },
  });
  // A new player for each showing. Start times can differ by a second between answers.
  const showing = useRef({ index: -1, startsAt: 0, key: 0 });
  const d = now.data;
  if (d && (d.index !== showing.current.index || Math.abs(Date.parse(d.startsAt) - showing.current.startsAt) > 2000)) {
    showing.current = { index: d.index, startsAt: Date.parse(d.startsAt), key: showing.current.key + 1 };
  }
  const [broken, setBroken] = useState(0);
  const guide = useQuery({
    queryKey: ['tv', channelId, 'epg', showing.current.key],
    queryFn: () => api<{ items: Programme[] }>(`${channelPath(channelId)}/epg?hours=6`),
    enabled: !!d,
    gcTime: 0,
  });
  useLeaveIfDisabled(now.error, guide.error);

  return (
    <Screen title={channels.data?.items.find(c => c.channelId === channelId)?.title ?? 'TV'}>
      {now.isLoading ? <Loading /> : null}
      <Problem error={now.error ?? guide.error} />
      {d ? (
        <>
          <PlayerHost
            key={showing.current.key}
            info={{ title: d.item.title }}
            uri={d.item.url}
            startAt={d.offsetSeconds}
            onEvent={e => e.kind === 'error' && setBroken(showing.current.key)}
          />
          {broken === showing.current.key ? <Muted>{tr('This programme cannot be played. The next one starts at')} {clock(d.endsAt)}.</Muted> : null}
          <Body>{d.item.title}</Body>
          <Muted>{clock(d.startsAt)} {tr('to')} {clock(d.endsAt)}</Muted>
        </>
      ) : null}
      {guide.data ? <Heading>{tr('Coming up')}</Heading> : null}
      {guide.data?.items.filter(p => d && Date.parse(p.startsAt) >= Date.parse(d.endsAt) - 2000).map(p => (
        <Card key={p.startsAt} title={p.title} detail={`${clock(p.startsAt)} to ${clock(p.endsAt)}`} />
      ))}
    </Screen>
  );
}
