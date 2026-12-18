/** An athlete or creator channel: subscribe to free tiers, read posts. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { api } from '@/api/http';
import { Body, Button, Card, go, Heading, Loading, money, Muted, Problem, requireSignIn, Screen } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct, usePages, when } from '@/social/api';

interface Channel {
  displayName?: string; bio?: string | null; isSubscribed: boolean; dmThreadId?: string | null;
  tiers: { id: string; label?: string; priceMinor?: number; currency?: string; cadence?: string }[];
}
interface ChannelPost { id: string; text?: string; createdAt?: string }

export default function ChannelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { signedIn } = useSession();
  const path = `/athletes/${enc(id)}`;
  const channel = useQuery({ queryKey: ['channel', id], queryFn: () => api<Channel>(`${path}/channel`) });
  const posts = usePages<ChannelPost>(['channel-posts', id], `${path}/posts`, 'posts');
  const act = useAct('channel', 'channel-posts', 'athlete-subscriptions');
  const c = channel.data;

  return (
    <Screen title={c?.displayName ?? 'Channel'}>
      {channel.isLoading ? <Loading /> : null}
      <Problem error={channel.error ?? posts.error ?? act.error} />
      {c?.bio ? <Body>{c.bio}</Body> : null}
      {c?.isSubscribed ? (
        <>
          <Muted>You are subscribed.</Muted>
          {c.dmThreadId ? <Button secondary label="SUBSCRIBER CHAT" onPress={() => go(`/social/thread/${enc(c.dmThreadId!)}`)} /> : null}
          <Button secondary label="UNSUBSCRIBE" busy={act.isPending} onPress={() => act.mutate(() => api(`${path}/subscribe`, { method: 'DELETE' }))} />
        </>
      ) : c?.tiers.map(t => (
        <Card key={t.id} title={t.label ?? 'Subscription'}
          detail={t.priceMinor ? `${money(t.priceMinor, t.currency)} ${t.cadence ?? 'monthly'}` : 'Free'}>
          {t.priceMinor ? <Muted>Not sold in the app yet.</Muted> : (
            <Button label="SUBSCRIBE" busy={act.isPending}
              onPress={() => requireSignIn(signedIn) && act.mutate(() => api(`${path}/subscribe`, { body: { tierId: t.id } }))} />
          )}
        </Card>
      ))}
      <Heading>Posts</Heading>
      {posts.data && !posts.items.length ? <Muted>No posts yet.</Muted> : null}
      {posts.items.map(p => <Card key={p.id} title={when(p.createdAt) || 'Post'} detail={p.text} />)}
      {posts.hasNextPage ? <Button secondary label="MORE" busy={posts.isFetchingNextPage} onPress={() => posts.fetchNextPage()} /> : null}
    </Screen>
  );
}
