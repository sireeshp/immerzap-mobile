/** The feed, a box to post in, and the way to communities and messages. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Field, go, Heading, Loading, Problem, requireSignIn, Screen, SignedIn, Empty } from '@/components/ui';
import { useSession } from '@/state/session';
import { useAct, useBlocked } from '@/social/api';
import { PostCard, type Post } from '@/social/PostCard';
import { tr } from '@/i18n/tr';

function FeedBody() {
  const [text, setText] = useState('');
  const blocked = useBlocked();
  const feed = useQuery({ queryKey: ['feed'], queryFn: () => api<{ items: Post[] }>('/feed') });
  const post = useAct('feed');
  const items = (feed.data?.items ?? [])
    .filter(p => !blocked.has(p.user_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <Screen title={tr('Feed')} list={{
      data: items,
      key: p => p.id,
      render: p => <PostCard post={p} />,
      empty: feed.data ? <Empty>{tr('No posts yet.')}</Empty> : null,
    }}>
      <Card icon="forum" title={tr('Communities')} onPress={() => go('/social/communities')} />
      <Card icon="mail" title={tr('Messages')} onPress={() => go('/social/messages')} />
      <Field value={text} onChangeText={setText} placeholder={tr('Share something')} multiline maxLength={2000} />
      <Button label={tr('POST')} busy={post.isPending} disabled={!text.trim()}
        onPress={() => post.mutate(() => api('/posts', { body: { text: text.trim() } }).then(() => setText('')))} />
      <Problem error={post.error ?? feed.error} />
      <Button secondary label={tr('REFRESH')} busy={feed.isRefetching} onPress={() => feed.refetch()} />
      <Heading>{tr('Latest')}</Heading>
      {feed.isLoading ? <Loading /> : null}
    </Screen>
  );
}

export default function FeedScreen() {
  const { signedIn, ready } = useSession();
  if (ready && signedIn) return <FeedBody />;
  return (
    <Screen title={tr('Feed')}>
      <Card icon="forum" title={tr('Communities')} onPress={() => go('/social/communities')} />
      <Card icon="mail" title={tr('Messages')} onPress={() => requireSignIn(signedIn) && go('/social/messages')} />
      <SignedIn why={tr('Sign in to see the feed and post.')}><></></SignedIn>
    </Screen>
  );
}
