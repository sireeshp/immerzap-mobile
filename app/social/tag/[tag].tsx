/** Posts with one #tag, newest first. */
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Button, Empty, Loading, Problem, Screen } from '@/components/ui';
import { Composer } from '@/social/Composer';
import { usePosts } from '@/social/HomeFeed';
import { PostCard } from '@/social/PostCard';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export default function TagScreen() {
  const { tag } = useLocalSearchParams<{ tag: string }>();
  const t = decodeURIComponent(String(tag ?? '')).replace(/^#/, '');
  const q = usePosts('tag-posts', `/hashtags/${encodeURIComponent(t)}/posts`);
  return (
    <Screen title={`#${t}`}>
      <Composer placeholder={`${tr('Post to')} #${t}`} />
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {q.isSuccess && !q.items.length ? <Empty>{tr('No posts with this tag yet. Be the first.')}</Empty> : null}
      <View style={{ gap: spacing.s }}>{q.items.map(p => <PostCard key={p.id} post={p} />)}</View>
      {q.hasNextPage ? <Button secondary label={tr('LOAD MORE')} busy={q.isFetchingNextPage} onPress={() => q.fetchNextPage()} /> : null}
    </Screen>
  );
}
