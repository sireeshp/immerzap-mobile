/** A post and its comments. */
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { spacing } from '@/theme/tokens';
import { api } from '@/api/http';
import { PlayerName } from '@/components/PlayerName';
import { Body, Button, Card, Field, Heading, Loading, Muted, Problem, requireSignIn, Screen, useLeaveIfDisabled } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct, useBlocked, when } from '@/social/api';
import { PostCard, type Post } from '@/social/PostCard';
import { Report } from '@/social/Report';
import { tr } from '@/i18n/tr';

interface Comment { id: string; user_id: string; display_name?: string; text: string; created_at: string; hidden?: boolean }

export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { signedIn, user } = useSession();
  const [text, setText] = useState('');
  const blocked = useBlocked();
  const path = `/posts/${enc(id)}`;
  const post = useQuery({ queryKey: ['post', id], queryFn: () => api<Post>(path) });
  const comments = useInfiniteQuery({
    queryKey: ['comments', id], initialPageParam: '' as string,
    queryFn: ({ pageParam }) => api<{ items: Comment[]; nextCursor?: string | null }>(`${path}/comments${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`),
    getNextPageParam: last => last.nextCursor ?? undefined,
  });
  const send = useAct('comments');
  useLeaveIfDisabled(post.error);
  const items = (comments.data?.pages.flatMap(p => p.items ?? []) ?? [])
    .filter(c => !blocked.has(c.user_id))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  return (
    <Screen title={tr('Post')} list={{
      data: items,
      key: c => c.id,
      render: c => (
        <Card title={when(c.created_at)}>
          <PlayerName userId={c.user_id} name={c.display_name || 'Fan'} />
          <Body>{c.text}</Body>
          {c.hidden ? <Muted>{tr('Waiting for review')}</Muted> : null}
          {c.user_id !== user?.userId ? <Report what="comment" path={`/comments/${enc(c.id)}/report`} /> : null}
        </Card>
      ),
      empty: comments.data ? <Muted>{tr('No comments yet.')}</Muted> : null,
      footer: (
        <View style={{ gap: spacing.m }}>
          {comments.hasNextPage ? <Button label={tr('LOAD MORE COMMENTS')} busy={comments.isFetchingNextPage} onPress={() => comments.fetchNextPage()} /> : null}
          <Field value={text} onChangeText={setText} placeholder={tr('Add a comment')} multiline maxLength={1000} />
          <Problem error={send.error} />
          <Button label={tr('COMMENT')} busy={send.isPending} disabled={!text.trim()}
            onPress={() => requireSignIn(signedIn) && send.mutate(() => api(`${path}/comments`, { body: { text: text.trim() } }).then(() => setText('')))} />
        </View>
      ),
    }}>
      {post.isLoading ? <Loading /> : null}
      <Problem error={post.error ?? comments.error} />
      {post.data ? <PostCard post={post.data} open /> : null}
      <Heading>{tr('Comments')}</Heading>
    </Screen>
  );
}
