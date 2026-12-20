import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, sizes, spacing, typography } from '@/theme/tokens';
import type { ContainerModule, ContentItem } from '@/types/content';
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
  const { width: screen } = useWindowDimensions();
  const items: ContentItem[] = module.items ?? [];
  if (items.length === 0) return null;

  const { style, cardSize } = lookFor(module);
  const inside = screen - spacing.l * 2;
  const key = (item: ContentItem, i: number) => `${item.contentId ?? i}-${i}`;

  let body;
  if (style === 'list') {
    body = (
      <View style={styles.vertList}>
        {items.map((item, i) => <ContentCard key={key(item, i)} item={item} variant="list" thumb={THUMB[cardSize]} />)}
      </View>
    );
  } else if (style === 'grid') {
    const card = gridCard(cardSize, inside, spacing.m);
    body = (
      <View style={styles.grid}>
        {items.map((item, i) => <ContentCard key={key(item, i)} item={item} {...card} flush />)}
      </View>
    );
  } else {
    // A banner fills the screen; with more than one, the next peeks in.
    const card = style === 'banner'
      ? { width: items.length > 1 ? inside - spacing.xl : inside, height: BANNER_HEIGHT[cardSize] }
      : ROW_CARD[cardSize];
    body = (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        snapToInterval={style === 'banner' ? card.width + spacing.m : undefined}
        decelerationRate={style === 'banner' ? 'fast' : 'normal'}
      >
        {items.map((item, i) => <ContentCard key={key(item, i)} item={item} {...card} />)}
      </ScrollView>
    );
  }

  return (
    <View style={styles.section}>
      {/* An empty title is a panel's cards that sit under no sub-heading. */}
      {module.title === '' ? null : (
        <View style={styles.header}>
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
    paddingHorizontal: spacing.l,
    marginBottom: spacing.m,
  },
  title: { color: colors.text, fontSize: sizes.xl, ...typography.title },
  count: { color: colors.textDim, fontSize: sizes.s, ...typography.mono },
  scroll: { paddingHorizontal: spacing.l },
  vertList: { paddingHorizontal: spacing.l },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: spacing.l, gap: spacing.m },
});
