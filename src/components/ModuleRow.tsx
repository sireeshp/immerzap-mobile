import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, sizes, spacing, typography } from '@/theme/tokens';
import type { ContainerModule, ContentItem } from '@/types/content';
import { ContentCard } from './ContentCard';

interface ModuleRowProps {
  module: ContainerModule;
}

/**
 * Renders a ContainerModule as either a horizontal scroll of tiles, or for
 * dense list-type modules (betting / shop / rooms / products) a vertical list
 * of compact rows.
 *
 * Replaces the original FlatList-inside-ScrollView pattern with a horizontal
 * ScrollView to silence VirtualizedLists nesting warnings. Modules typically
 * hold <30 items so virtualization isn't needed.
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
              key={`${item.contentId ?? i}-${i}`}
              item={item}
              variant="list"
            />
          ))}
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scroll}
        >
          {items.map((item, i) => (
            <ContentCard
              key={`${item.contentId ?? i}-${i}`}
              item={item}
              variant="tile"
            />
          ))}
        </ScrollView>
      )}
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
});
