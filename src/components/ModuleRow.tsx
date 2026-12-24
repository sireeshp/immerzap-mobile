import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRoomy } from '@/theme/roomy';
import { colors, sizes, spacing, typography } from '@/theme/tokens';
import type { ContainerModule, ContentItem } from '@/types/content';
import { BettingCard } from './BettingCard';
import { ContentCard } from './ContentCard';
import { BANNER_HEIGHT, gridCard, lookFor, ROW_CARD, THUMB } from './shelf';

interface ModuleRowProps {
  module: ContainerModule;
}

/**
 * One shelf, drawn as the server's `display` says: banner, row, grid or list.
 * No FlatList (it would nest inside the screen's ScrollView); shelves are short.
 */
export function ModuleRow({ module }: ModuleRowProps) {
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
            {item.contentType === 'betting.event' ? <BettingCard item={item} /> : <ContentCard item={item} variant="list" thumb={bigger(THUMB[cardSize])} />}
          </View>
        ))}
      </View>
    );
  } else if (style === 'grid') {
    // Larger screens show fewer, bigger tiles so names are not cut off.
    const card = gridCard(cardSize, inside, gap, large ? 1.7 : 1);
    body = (
      <View style={[styles.columns, side, { gap }]}>
        {items.map((item, i) => <ContentCard key={key(item, i)} item={item} {...card} flush />)}
      </View>
    );
  } else {
    // A banner fills the screen; with more than one, the next peeks in.
    const card = style === 'banner'
      ? { width: items.length > 1 ? inside - spacing.xl : inside, height: Math.round(BANNER_HEIGHT[cardSize] * (large ? 1.6 : 1)) }
      : bigger(ROW_CARD[cardSize]);
    body = (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[side, { gap: gap - spacing.m }]}
        snapToInterval={style === 'banner' ? card.width + gap : undefined}
        decelerationRate={style === 'banner' ? 'fast' : 'normal'}
      >
        {items.map((item, i) => <ContentCard key={key(item, i)} item={item} {...card} />)}
      </ScrollView>
    );
  }

  return (
    <View style={[styles.section, large && styles.sectionLarge]}>
      {/* An empty title is a panel's cards that sit under no sub-heading. */}
      {module.title === '' ? null : (
        <View style={[styles.header, side, large && { marginBottom: spacing.l }]}>
          <Text style={styles.title}>{module.title ?? module.moduleId}</Text>
          <Text style={styles.count}>{items.length}</Text>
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
  count: { color: colors.textDim, fontSize: sizes.s, ...typography.mono },
  sectionLarge: { marginTop: spacing.xxxl },
  columns: { flexDirection: 'row', flexWrap: 'wrap' },
});
