/** Half-watched videos, at the top of Home: the account's, or for a guest this phone's. Hidden when empty. */
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { SyncHint } from '@/components/SyncHint';
import { go } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { ContentItem } from '@/types/content';
import { readGuestWatched, type Watched } from '@/watch/local';

interface Progress { content_id: string; progress_sec: number; duration_sec: number; updated_at: string }

export function ContinueWatching() {
  const { signedIn, user } = useSession();
  const rows = useQuery({
    queryKey: ['continue-watching', signedIn ? user?.userId : 'device'],
    // A guest's list is on the phone, so it needs no connection.
    networkMode: signedIn ? 'online' : 'always',
    queryFn: () => (signedIn ? fromAccount() : readGuestWatched()),
  });

  if (!rows.data?.length) return null;
  return (
    <View style={styles.block}>
      <Text style={styles.heading}>CONTINUE WATCHING</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {rows.data.map(({ contentId, moduleId, title, image, at, duration }) => (
          <Pressable
            key={contentId}
            accessibilityRole="button"
            accessibilityLabel={`Resume ${title ?? 'video'}`}
            style={styles.card}
            onPress={() => go(`/detail/${encodeURIComponent(moduleId)}/${encodeURIComponent(contentId)}?resume=${at}`)}
          >
            <Image source={{ uri: image }} style={styles.image} contentFit="cover" />
            <View style={styles.bar}>
              <View style={[styles.done, { width: `${Math.min(100, (100 * at) / (duration || 1))}%` }]} />
            </View>
            <Text style={styles.title} numberOfLines={1}>{title ?? contentId}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {!signedIn ? <View style={styles.hint}><SyncHint dismissable /></View> : null}
    </View>
  );
}

async function fromAccount(): Promise<Omit<Watched, 'updatedAt'>[]> {
  // Progress rows carry no title; the watch history has the catalogue items.
  const [progress, history] = await Promise.all([
    api<{ items: Progress[] }>('/me/continue-watching'),
    api<{ items: ContentItem[] }>('/user/history'),
  ]);
  return progress.items
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .flatMap(p => {
      const item = history.items.find(i => i.contentId === p.content_id);
      return item?.moduleId ? [{
        contentId: p.content_id, moduleId: item.moduleId, title: item.info?.title,
        image: item.info?.thumbnailUrl || item.info?.posterUrl, at: p.progress_sec, duration: p.duration_sec,
      }] : [];
    });
}

const styles = StyleSheet.create({
  block: { marginBottom: spacing.l, gap: spacing.s },
  heading: { color: colors.textDim, fontSize: sizes.xs, paddingHorizontal: spacing.l, ...typography.eyebrow },
  row: { paddingHorizontal: spacing.l, gap: spacing.m },
  card: { width: 200, gap: 4 },
  image: { width: 200, height: 112, borderRadius: radius.md, backgroundColor: colors.surface },
  bar: { height: 3, backgroundColor: colors.surface },
  done: { height: 3, backgroundColor: colors.brand },
  hint: { paddingHorizontal: spacing.l },
  title: { color: colors.text, fontSize: sizes.s },
});
