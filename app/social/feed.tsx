/** The feed, a box to post in, and the way to communities and messages. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Field, go, Heading, Loading, Problem, requireSignIn, Screen, SignedIn, Empty } from '@/components/ui';
import { useSession } from '@/state/session';
import { useAct, useBlocked } from '@/social/api';
import { PostCard, type Post } from '@/social/PostCard';

function Feed() {
  const [text, setText] = useState('');
  const blocked = useBlocked();
  const feed = useQuery({ queryKey: ['feed'], queryFn: () => api<{ items: Post[] }>('/feed') });
  const post = useAct('feed');
  const items = (feed.data?.items ?? [])
    .filter(p => !blocked.has(p.user_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <>
      <Field value={text} onChangeText={setText} placeholder="Share something" multiline maxLength={2000} />
      <Button label="POST" busy={post.isPending} disabled={!text.trim()}
        onPress={() => post.mutate(() => api('/posts', { body: { text: text.trim() } }).then(() => setText('')))} />
      <Problem error={post.error ?? feed.error} />
      <Button secondary label="REFRESH" busy={feed.isRefetching} onPress={() => feed.refetch()} />
      <Heading>Latest</Heading>
      {feed.isLoading ? <Loading /> : null}
      {feed.data && !items.length ? <Empty>No posts yet.</Empty> : null}
      {items.map(p => <PostCard key={p.id} post={p} />)}
    </>
  );
}

export default function FeedScreen() {
  const { signedIn } = useSession();
  return (
    <Screen title="Feed">
      <Card icon="forum" title="Communities" onPress={() => go('/social/communities')} />
      <Card icon="mail" title="Messages" onPress={() => requireSignIn(signedIn) && go('/social/messages')} />
      <SignedIn why="Sign in to see the feed and post."><Feed /></SignedIn>
    </Screen>
  );
}
