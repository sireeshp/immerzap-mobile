import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/http';
import { useSession } from '@/state/session';
import { go } from './ui';
import { MaterialIcons } from '@expo/vector-icons';
import { FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRoomy } from '@/theme/roomy';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { ContainerModule, ContentItem } from '@/types/content';
import { BettingCard } from './BettingCard';
import { MatchTile, QuickPickCard } from '@/home/Cards';
import { ContentCard } from './ContentCard';
import { BANNER_HEIGHT, gridCard, lookFor, ROW_CARD, THUMB } from './shelf';

export interface ModulePart { first: boolean; total: number }
interface ModuleRowProps {
  module: ContainerModule;
  /** One slice of a long shelf: only the first slice carries the heading and the space above. */
  part?: ModulePart;
}

type Roomy = ReturnType<typeof useRoomy>;

/** How many cards go in one slice of a wrapping shelf: a whole number of rows, so each slice ends on a full row. */
function perSlice(module: ContainerModule, r: Roomy): number {
  const { style, cardSize } = lookFor(module);
  const gap = r.large ? spacing.xl : spacing.m;
  const inside = Math.min(r.width, 1400) - r.gutter * 2;
  if (style === 'list') return (r.large ? r.columns : 1) * 4;
  if (style === 'grid') {
    const card = gridCard(cardSize, inside, gap, r.large ? 1.7 : 1);
    return Math.max(1, Math.floor((inside + gap) / (card.width + gap))) * 4;
  }
  return Infinity;
}

/** A shelf cut into slices of whole rows, so a screen made of a list draws only the slices near the viewport (a row or banner shelf scrolls sideways and is windowed by its own list). */
export function moduleParts(module: ContainerModule, r: Roomy): { key: string; module: ContainerModule; part: ModulePart }[] {
  const items = module.items ?? [];
  if (!items.length) return [];
  const per = perSlice(module, r);
  const out: { key: string; module: ContainerModule; part: ModulePart }[] = [];
  for (let at = 0; at < items.length; at += per) {
    out.push({ key: `${module.moduleId}-${module.title ?? ''}-${at}`, module: { ...module, items: items.slice(at, at + per) }, part: { first: at === 0, total: items.length } });
    if (per === Infinity) break;
  }
  return out;
}

/**
 * One shelf, drawn as the server's `display` says: banner, row, grid or list.
 * A shelf that scrolls sideways is a horizontal FlatList, so only the cards near the edge are drawn.
 * A tall shelf is cut into slices by `moduleParts`, which the screen's own list windows.
 */
export function ModuleRow({ module, part }: ModuleRowProps) {
  const rail = useRef<{ scrollToOffset: (o: { offset: number; animated: boolean }) => void } | null>(null);
  const at = useRef(0);
  const { signedIn } = useSession();
  const client = useQueryClient();
  const [following, setFollowing] = useState<boolean>(!!module.followed);
  const follow = useMutation({
    mutationFn: () => api<{ followed: boolean }>(`/me/competitions/${encodeURIComponent(module.competitionId!)}`, { method: following ? 'DELETE' : 'PUT' }),
    onSuccess: r => { setFollowing(r.followed); client.invalidateQueries({ queryKey: ['home', 'side'] }); client.invalidateQueries({ queryKey: ['container', 'container_home'] }); },
  });
  const nudge = (d: number) => { at.current = Math.max(0, at.current + d * 360); rail.current?.scrollToOffset({ offset: at.current, animated: true }); };
  const { large, width: screen, columns, gutter, scale } = useRoomy();
  const gap = large ? spacing.xl : spacing.m;
  const side = { paddingHorizontal: gutter };
  const bigger = (size: { width: number; height: number }) => ({ width: Math.round(size.width * scale), height: Math.round(size.height * scale) });
  const items: ContentItem[] = module.items ?? [];
  if (items.length === 0) return null;

  const { style, cardSize } = lookFor(module);
  // The website's pages stop widening at 1400.
  const inside = Math.min(screen, 1400) - gutter * 2;
  const key = (item: ContentItem, i: number) => `${item.contentId ?? i}-${i}`;

  let body;
  if (style === 'list') {
    body = (
      // A large screen reads better with cards side by side than with very long rows.
      <View style={[side, large && styles.columns, large && { columnGap: gap }]}>
        {items.map((item, i) => (
          <View key={key(item, i)} style={large ? { width: Math.floor((inside - gap * (columns - 1)) / columns) } : undefined}>
            {item.contentType === 'pick.quick' ? <QuickPickCard item={item} /> : item.contentType === 'betting.event' ? <BettingCard item={item} /> : <ContentCard item={item} variant="list" thumb={bigger(THUMB[cardSize])} />}
          </View>
        ))}
      </View>
    );
  } else if (style === 'grid') {
    // Larger screens show fewer, bigger tiles so names are not cut off.
    const card = gridCard(cardSize, inside, gap, large ? 1.7 : 1);
    body = (
      <View style={[styles.columns, side, { gap }]}>
        {items.map((item, i) => (
          // A match to bet or predict on keeps its teams, status and answer buttons; a thumbnail would drop them.
          item.contentType === 'betting.event'
            ? <View key={key(item, i)} style={{ flexGrow: 1, flexBasis: 300, maxWidth: large ? 520 : undefined }}><BettingCard item={item} /></View>
            : <ContentCard key={key(item, i)} item={item} {...card} flush />
        ))}
      </View>
    );
  } else {
    // A banner fills the screen; with more than one, the next peeks in.
    const card = style === 'banner'
      ? { width: items.length > 1 ? inside - spacing.xl : inside, height: Math.round(BANNER_HEIGHT[cardSize] * (large ? 1.6 : 1)) }
      : bigger(ROW_CARD[cardSize]);
    body = (
      <FlatList
        ref={(r: unknown) => { rail.current = r as never; }}
        onScroll={e => { at.current = e.nativeEvent.contentOffset.x; }}
        scrollEventThrottle={50}
        horizontal
        data={items}
        keyExtractor={key}
        renderItem={({ item }) => (item.contentType === 'pick.quick'
          ? <QuickPickCard item={item} />
          : item.contentType === 'betting.event' && item.info?.state && item.info?.teams
            ? <MatchTile item={item} />
            : item.contentType === 'betting.event'
              ? <View style={{ width: Math.max(card.width, 300) }}><BettingCard item={item} /></View>
              : <ContentCard item={item} {...card} />)}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[side, { gap: gap - spacing.m }]}
        snapToInterval={style === 'banner' ? card.width + gap : undefined}
        decelerationRate={style === 'banner' ? 'fast' : 'normal'}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={5}
      />
    );
  }

  return (
    <View style={[part?.first === false ? undefined : styles.section, part?.first === false ? undefined : large && styles.sectionLarge, part?.first === false && { marginTop: gap }]}>
      {/* An empty title is a panel's cards that sit under no sub-heading. */}
      {module.title === '' || part?.first === false ? null : (
        <View style={[styles.header, side, large && { marginBottom: spacing.l }]}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.m, flexWrap: 'wrap' }}>
            <Text style={styles.title}>{module.title ?? module.moduleId}</Text>
            {module.competitionId ? (
              <Pressable accessibilityRole="button" accessibilityState={{ selected: following }} disabled={follow.isPending}
                onPress={() => (signedIn ? follow.mutate() : go('/sign-in'))} style={[styles.follow, following && styles.followOn]}>
                <MaterialIcons name={following ? 'check' : 'add'} size={14} color={following ? colors.textInverse : colors.text} />
                <Text style={[styles.followText, following && { color: colors.textInverse }]}>{following ? 'Following' : 'Follow'}</Text>
              </Pressable>
            ) : null}
          </View>
          {Platform.OS === 'web' && style !== 'list' && style !== 'grid' ? (
            <View style={{ flexDirection: 'row', gap: spacing.s }}>
              {(['chevron-left', 'chevron-right'] as const).map((n, k) => (
                <Pressable key={n} accessibilityRole="button" accessibilityLabel={k ? 'Scroll right' : 'Scroll left'} onPress={() => nudge(k ? 1 : -1)} style={styles.arrow}><MaterialIcons name={n} size={22} color={colors.text} /></Pressable>
              ))}
            </View>
          ) : <Text style={styles.count}>{part?.total ?? items.length}</Text>}
        </View>
      )}
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: spacing.xl },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: spacing.m,
  },
  title: { color: colors.text, fontSize: sizes.xl, ...typography.title },
  follow: { flexDirection: 'row', alignItems: 'center', gap: 2, borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.pill, paddingHorizontal: spacing.m, paddingVertical: 4 },
  followOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  followText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  arrow: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center' },
  count: { color: colors.textDim, fontSize: sizes.s, ...typography.mono },
  sectionLarge: { marginTop: spacing.xxxl },
  columns: { flexDirection: 'row', flexWrap: 'wrap' },
});
