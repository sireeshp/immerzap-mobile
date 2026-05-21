import { FlatList, StyleSheet, Text, View } from 'react-native';
import { colors, sizes, spacing, typography } from '@/theme/tokens';
import type { ContainerModule, ContentItem } from '@/types/content';
import { ContentCard } from './ContentCard';

interface ModuleRowProps {
  module: ContainerModule;
}

/**
 * Renders one ContainerModule as a horizontal scrolling row of ContentCards.
 * The card variant is picked based on moduleType:
 *   - Featured-style modules → larger feature cards
 *   - everything else → standard tiles
 *
 * For very dense list-y modules (Betting, Shop) we render a vertical list of
 * "list" variant cards instead — much more readable than a horizontal scroll.
 */
export function ModuleRow({ module }: ModuleRowProps) {
  const items: ContentItem[] = module.items ?? [];
  if (items.length === 0) return null;

  const moduleType = (module.moduleType ?? '').toLowerCase();
  const isVerticalList =
    moduleType.includes('betting') ||
    moduleType.includes('product') ||
    moduleType.includes('merch') ||
    moduleType.includes('room');

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.title}>{module.title ?? module.moduleId}</Text>
        <Text style={styles.count}>{items.length}</Text>
      </View>

      {isVerticalList ? (
        <View style={styles.vertList}>
          {items.slice(0, 8).map((item, i) => (
            <ContentCard
              key={`${item.contentId}-${i}`}
              item={item}
              variant="list"
            />
          ))}
        </View>
      ) : (
        <FlatList
          horizontal
          data={items}
          keyExtractor={(item, i) => `${item.contentId ?? i}`}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scroll}
          renderItem={({ item }) => <ContentCard item={item} variant="tile" />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: spacing.xl,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingHorizontal: spacing.l,
    marginBottom: spacing.m,
  },
  title: {
    color: colors.text,
    fontSize: sizes.xl,
    ...typography.title,
  },
  count: {
    color: colors.textDim,
    fontSize: sizes.s,
    ...typography.mono,
  },
  scroll: {
    paddingHorizontal: spacing.l,
  },
  vertList: {
    paddingHorizontal: spacing.l,
  },
});
