/** An athlete or creator channel: subscribe to free tiers, read posts. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Linking, Platform } from 'react-native';
import { api } from '@/api/http';
import { buyPlan, loadSubscriptions } from '@/purchases/store';
import { Body, Button, Card, go, Heading, Loading, money, Muted, Problem, requireSignIn, Screen } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct, usePages, when } from '@/social/api';
import { tr } from '@/i18n/tr';

interface Channel {
  displayName?: string; bio?: string | null; isSubscribed: boolean; dmThreadId?: string | null;
  tiers: { id: string; label?: string; priceMinor?: number; currency?: string; cadence?: string; storeProductIds?: { apple?: string; google?: string } }[];
}
const STORE = Platform.OS === 'ios' ? 'apple' : 'google';
const MANAGE = Platform.OS === 'ios' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions';
interface ChannelPost { id: string; text?: string; createdAt?: string }

export default function ChannelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { signedIn } = useSession();
  const path = `/athletes/${enc(id)}`;
  const channel = useQuery({ queryKey: ['channel', id], queryFn: () => api<Channel>(`${path}/channel`) });
  const posts = usePages<ChannelPost>(['channel-posts', id], `${path}/posts`, 'posts');
  const act = useAct('channel', 'channel-posts', 'athlete-subscriptions');
  const c = channel.data;
  const client = useQueryClient();
  const skuOf = (t: Channel['tiers'][number]) => t.storeProductIds?.[STORE] ?? `creator.${id}.${t.id}`.toLowerCase();
  const paid = c?.tiers.filter(t => t.priceMinor) ?? [];
  const store = useQuery({ queryKey: ['creator-products', paid.map(skuOf)], queryFn: () => loadSubscriptions(paid.map(skuOf)), enabled: !!paid.length });
  const buy = useMutation({
    mutationFn: buyPlan,
    onSettled: () => Promise.all(['channel', 'channel-posts', 'athlete-subscriptions'].map(key => client.invalidateQueries({ queryKey: [key] }))),
  });

  return (
    <Screen
      title={c?.displayName ?? 'Channel'}
      list={{
        data: posts.items,
        key: p => p.id,
        render: p => <Card title={when(p.createdAt) || 'Post'} detail={p.text} />,
        onEnd: () => { if (posts.hasNextPage && !posts.isFetchingNextPage) posts.fetchNextPage(); },
        footer: posts.hasNextPage ? <Button secondary label={tr('MORE')} busy={posts.isFetchingNextPage} onPress={() => posts.fetchNextPage()} /> : null,
      }}
    >
      {channel.isLoading ? <Loading /> : null}
      <Problem error={channel.error ?? posts.error ?? act.error ?? buy.error} />
      {c?.bio ? <Body>{c.bio}</Body> : null}
      {c?.isSubscribed ? (
        <>
          <Muted>{tr('You are subscribed.')}</Muted>
          {c.dmThreadId ? <Button secondary label={tr('SUBSCRIBER CHAT')} onPress={() => go(`/social/thread/${enc(c.dmThreadId!)}`)} /> : null}
          <Button secondary label={tr('UNSUBSCRIBE')} busy={act.isPending} onPress={() => act.mutate(() => api(`${path}/subscribe`, { method: 'DELETE' }))} />
          {paid.length && Platform.OS !== 'web' ? (
            <>
              <Muted>{tr('If you pay for this through the app store, cancel it there too: unsubscribing here does not stop the payments.')}</Muted>
              <Button secondary label={tr('MANAGE STORE SUBSCRIPTIONS')} onPress={() => { Linking.openURL(MANAGE).catch(() => undefined); }} />
            </>
          ) : null}
        </>
      ) : c?.tiers.map(t => (
        <Card key={t.id} title={t.label ?? 'Subscription'}
          detail={!t.priceMinor ? 'Free'
          // Once the store sells it, only the store's price is shown, on the button.
          : store.data?.some(p => p.sku === skuOf(t)) ? 'Renews monthly until you cancel in your store account.'
          : `${money(t.priceMinor, t.currency)} ${t.cadence ?? 'monthly'}, renews until you cancel`}>
          {t.priceMinor ? (() => {
            const product = store.data?.find(p => p.sku === skuOf(t));
            if (product) {
              return <Button label={`SUBSCRIBE ${product.price ?? ''} A MONTH`} busy={buy.isPending} onPress={() => requireSignIn(signedIn) && buy.mutate(product)} />;
            }
            return <Muted>{store.isLoading ? 'Checking the store…' : 'Not available in the store yet.'}</Muted>;
          })() : (
            <Button label={tr('SUBSCRIBE')} busy={act.isPending}
              onPress={() => requireSignIn(signedIn) && act.mutate(() => api(`${path}/subscribe`, { body: { tierId: t.id } }))} />
          )}
        </Card>
      ))}
      <Heading>{tr('Posts')}</Heading>
      {posts.data && !posts.items.length ? <Muted>{tr('No posts yet.')}</Muted> : null}
    </Screen>
  );
}
