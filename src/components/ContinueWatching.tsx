/** Half-watched videos, at the top of Home: the account's, or for a guest this phone's. Hidden when empty. */
import { useRoomy } from '@/theme/roomy';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { SyncHint } from '@/components/SyncHint';
import { go } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { ContentItem } from '@/types/content';
import { BettingCard } from '@/components/BettingCard';
import { useQueryClient } from '@tanstack/react-query';
import { useContainer } from '@/api/client';
import type { ContainerResponse } from '@/types/content';
import { MaterialIcons } from '@expo/vector-icons';
import { trackContinueOpen, useContinue, type ContinueKind } from '@/continue/store';
import { readGuestWatched, type Watched } from '@/watch/local';
import { tr } from '@/i18n/tr';

interface Progress { content_id: string; progress_sec: number; duration_sec: number; updated_at: string }

export function ContinueWatching() {
  const { signedIn, user } = useSession();
  const { large, gutter, scale } = useRoomy();
  const side = { paddingHorizontal: gutter };
  const picture = { width: Math.round(200 * scale), height: Math.round(112 * scale) };
  const rows = useQuery({
    queryKey: ['continue-watching', signedIn ? user?.userId : 'device'],
    // A guest's list is on the phone, so it needs no connection.
    networkMode: signedIn ? 'online' : 'always',
    queryFn: () => (signedIn ? fromAccount() : readGuestWatched()),
  });

  const local = useContinue();
  const scroller = useRef<{ scrollTo: (o: { x: number; animated: boolean }) => void } | null>(null);
  const at = useRef(0);
  const nudge = (d: number) => { at.current = Math.max(0, at.current + d * 360); scroller.current?.scrollTo({ x: at.current, animated: true }); };
  // A match is drawn as the same card Home shows for it (found in the lists already loaded), so it is the same card with live numbers.
  const home = useContainer('container_home').data;
  const client = useQueryClient();
  const cardFor = (matchId: string): ContentItem | undefined => {
    const lists = [home, client.getQueryData<ContainerResponse>(['container', 'container_predict']), client.getQueryData<ContainerResponse>(['container', 'container_live'])];
    for (const c of lists) for (const m of c?.modules ?? []) for (const i of m.items ?? []) if (i.contentType === 'betting.event' && i.info?.betting?.matchId === matchId) return i;
    return undefined;
  };
  if (!rows.data?.length && !local.length) return null;
  return (
    <View style={styles.block}>
      <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, side]}>
        <Text style={styles.heading}>{tr('Continue')}</Text>
        {Platform.OS === 'web' ? (
          <View style={{ flexDirection: 'row', gap: spacing.s }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Scroll left" onPress={() => nudge(-1)}><MaterialIcons name="chevron-left" size={28} color={colors.text} /></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Scroll right" onPress={() => nudge(1)}><MaterialIcons name="chevron-right" size={28} color={colors.text} /></Pressable>
          </View>
        ) : null}
      </View>
      <ScrollView ref={(r: unknown) => { scroller.current = r as never; }} horizontal onScroll={e => { at.current = e.nativeEvent.contentOffset.x; }} scrollEventThrottle={50} showsHorizontalScrollIndicator={Platform.OS === 'web'} contentContainerStyle={[styles.row, side, large && { gap: spacing.xl }]}>
        {local.map(e => {
          const card = e.kind === 'match' || e.kind === 'predict' ? cardFor(e.id) : undefined;
          if (card) return <View key={`${e.kind}:${e.id}`} style={{ width: 340 }}><BettingCard item={card} /></View>;
          return (
          <Pressable key={`${e.kind}:${e.id}`} accessibilityRole="button" accessibilityLabel={`Continue ${e.title}`} style={[styles.card, { width: picture.width }]} onPress={() => { trackContinueOpen(e); go(e.route); }}>
            <View style={[styles.image, picture, styles.tile]}>
              {e.images?.length ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.m }}>
                  <Image source={{ uri: e.images[0] }} style={styles.crest} contentFit="contain" />
                  {e.images[1] ? <><Text style={styles.kind}>V</Text><Image source={{ uri: e.images[1] }} style={styles.crest} contentFit="contain" /></> : null}
                </View>
              ) : <MaterialIcons name={ICON[e.kind]} size={30} color={colors.brand} />}
              <Text style={styles.kind}>{e.sub?.startsWith('Live') ? '● LIVE' : LABEL[e.kind]}</Text>
            </View>
            <Text style={styles.title} numberOfLines={1}>{e.title}</Text>
            {e.sub ? <Text style={styles.sub} numberOfLines={1}>{e.sub}</Text> : null}
          </Pressable>
          );
        })}
        {(rows.data ?? []).map(({ contentId, moduleId, title, image, at, duration }) => (
          <Pressable
            key={contentId}
            accessibilityRole="button"
            accessibilityLabel={`Resume ${title ?? 'video'}`}
            style={[styles.card, { width: picture.width }]}
            onPress={() => go(`/detail/${encodeURIComponent(moduleId)}/${encodeURIComponent(contentId)}?resume=${at}`)}
          >
            <Image source={{ uri: image }} style={[styles.image, picture]} contentFit="cover" />
            <View style={styles.bar}>
              <View style={[styles.done, { width: `${Math.min(100, (100 * at) / (duration || 1))}%` }]} />
            </View>
            <Text style={styles.title} numberOfLines={1}>{title ?? contentId}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {!signedIn ? <View style={side}><SyncHint dismissable /></View> : null}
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

const ICON: Record<ContinueKind, keyof typeof MaterialIcons.glyphMap> = { match: 'sports-score', game: 'sports-esports', predict: 'casino', casino: 'style' };
const LABEL: Record<ContinueKind, string> = { match: 'MATCH', game: 'GAME', predict: 'PREDICTION', casino: 'CASINO' };

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: colors.border },
  crest: { width: 56, height: 56 },
  kind: { color: colors.textDim, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 0.8 },
  sub: { color: colors.textMuted, fontSize: sizes.xs },
  block: { marginTop: spacing.xl, marginBottom: spacing.s, gap: spacing.m },
  heading: { color: colors.text, fontSize: sizes.xl, ...typography.title },
  row: { gap: spacing.m },
  card: { gap: 4 },
  image: { borderRadius: radius.md, backgroundColor: colors.surface },
  bar: { height: 3, backgroundColor: colors.surface },
  done: { height: 3, backgroundColor: colors.brand },
  title: { color: colors.text, fontSize: sizes.s },
});
