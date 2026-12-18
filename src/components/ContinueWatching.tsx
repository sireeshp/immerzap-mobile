/** Half-watched videos, at the top of Home. Hidden for guests and when empty. */
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { go } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { ContentItem } from '@/types/content';

interface Progress { content_id: string; progress_sec: number; duration_sec: number; updated_at: string }

export function ContinueWatching() {
  const { signedIn } = useSession();
  const rows = useQuery({
    queryKey: ['continue-watching'],
    enabled: signedIn,
    queryFn: async () => {
      // Progress rows carry no title; the watch history has the catalogue items.
      const [progress, history] = await Promise.all([
        api<{ items: Progress[] }>('/me/continue-watching'),
        api<{ items: ContentItem[] }>('/user/history'),
      ]);
      return progress.items
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .flatMap(p => {
          const item = history.items.find(i => i.contentId === p.content_id);
          return item?.moduleId ? [{ ...p, item }] : [];
        });
    },
  });

  if (!signedIn || !rows.data?.length) return null;
  return (
    <View style={styles.block}>
      <Text style={styles.heading}>CONTINUE WATCHING</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {rows.data.map(({ item, progress_sec, duration_sec }) => (
          <Pressable
            key={item.contentId}
            accessibilityRole="button"
            accessibilityLabel={`Resume ${item.info?.title ?? 'video'}`}
            style={styles.card}
            onPress={() => go(`/detail/${encodeURIComponent(item.moduleId!)}/${encodeURIComponent(item.contentId!)}?resume=${progress_sec}`)}
          >
            <Image source={{ uri: item.info?.thumbnailUrl || item.info?.posterUrl }} style={styles.image} contentFit="cover" />
            <View style={styles.bar}>
              <View style={[styles.done, { width: `${Math.min(100, (100 * progress_sec) / (duration_sec || 1))}%` }]} />
            </View>
            <Text style={styles.title} numberOfLines={1}>{item.info?.title ?? item.contentId}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginBottom: spacing.l, gap: spacing.s },
  heading: { color: colors.textDim, fontSize: sizes.xs, paddingHorizontal: spacing.l, ...typography.eyebrow },
  row: { paddingHorizontal: spacing.l, gap: spacing.m },
  card: { width: 200, gap: 4 },
  image: { width: 200, height: 112, borderRadius: radius.md, backgroundColor: colors.surface },
  bar: { height: 3, backgroundColor: colors.surface },
  done: { height: 3, backgroundColor: colors.brand },
  title: { color: colors.text, fontSize: sizes.s },
});
