/** The Feed on Home: a box to post in, a row of sports and trending tags to filter by, and the posts, newest first. */
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Chip, Empty, Heading, Loading, Muted, Problem, SignedIn, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { useBlocked } from './api';
import { Composer, useSportTags } from './Composer';
import { PostCard, type Post } from './PostCard';
import { colors, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Page { items?: Post[]; posts?: Post[]; nextCursor?: string | null }

export function usePosts(key: string, path: string, enabled = true) {
  const sep = path.includes('?') ? '&' : '?';
  const q = useInfiniteQuery({
    queryKey: [key, path], enabled, retry: false, initialPageParam: '',
    queryFn: ({ pageParam }) => api<Page>(`${path}${pageParam ? `${sep}cursor=${encodeURIComponent(pageParam)}` : ''}`),
    getNextPageParam: last => last.nextCursor ?? undefined,
  });
  const blocked = useBlocked();
  const items = (q.data?.pages.flatMap(p => p.items ?? p.posts ?? []) ?? []).filter(p => !blocked.has(p.user_id));
  return { ...q, items };
}

export function HomeFeed() {
  const { signedIn } = useSession();
  const [filter, setFilter] = useState<string>('');
  const [tab, setTab] = useState<'forYou' | 'following' | 'trending'>('forYou');
  const SPORTS = useSportTags().map(s => s.sport);
  const isSport = SPORTS.includes(filter);
  // Signed out, a sport or tag still opens: those lists are public.
  const path = !signedIn && filter ? `/hashtags/${encodeURIComponent(filter)}/posts` : `/feed?tab=${tab}${filter ? `&${isSport ? 'sport' : 'tag'}=${encodeURIComponent(filter)}` : ''}`;
  const feed = usePosts('feed-home', path, signedIn || !!filter);
  const trending = useQuery({ queryKey: ['tags', 'trending'], staleTime: 120_000, retry: false, queryFn: () => api<{ items: { tag: string; posts: number }[] }>('/hashtags/trending?limit=8') });
  const tags = (trending.data?.items ?? []).map(t => t.tag).filter(t => !SPORTS.includes(t));
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.void }} contentContainerStyle={{ padding: spacing.l, gap: spacing.m, paddingBottom: 120, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
      <SignedIn why={tr('Sign in to post and follow the feed.')}><Composer /></SignedIn>
      <Wrap>{([['forYou', 'For you'], ['following', 'Following'], ['trending', 'Trending']] as const).map(([k, l]) => <Chip key={k} label={tr(l)} on={tab === k} onPress={() => setTab(k)} />)}</Wrap>
      <Heading>{tr('Browse by')}</Heading>
      {/* One row that scrolls sideways, instead of three rows of tags. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: spacing.s, paddingRight: spacing.l }}>
        <Chip label={tr('Everything')} on={!filter} onPress={() => setFilter('')} />
        {SPORTS.map(s => <Chip key={s} label={`#${s}`} on={filter === s} onPress={() => setFilter(filter === s ? '' : s)} />)}
        {tags.map(t => <Chip key={t} label={`#${t}`} on={filter === t} onPress={() => setFilter(filter === t ? '' : t)} />)}
      </ScrollView>
      {feed.isLoading ? <Loading /> : null}
      <Problem error={feed.error} />
      {!filter && !signedIn ? <Muted>{tr('Sign in to see the people and communities you follow. Pick a sport above to read what fans are saying.')}</Muted> : null}
      {feed.isSuccess && !feed.items.length ? <Empty>{filter ? tr('No posts with this tag yet. Be the first.') : tr('No posts yet. Follow people and join communities to fill your feed.')}</Empty> : null}
      <View style={{ gap: spacing.s }}>{feed.items.map(p => <PostCard key={p.id} post={p} />)}</View>
      {feed.hasNextPage ? <Button secondary label={tr('LOAD MORE')} busy={feed.isFetchingNextPage} onPress={() => feed.fetchNextPage()} /> : null}
    </ScrollView>
  );
}
