/** A screen gathered into panels (the server's `panel_*` modules): one tab each, with sub-headings. */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '@/theme/tokens';
import type { ContainerModule, ContentItem } from '@/types/content';
import { ModuleRow } from './ModuleRow';
import { Chip, Wrap } from './ui';

export const isPanel = (module: ContainerModule) => !!module.moduleId?.startsWith('panel_');

/** The items under each `group`, in the order the groups first appear. An advert has none. */
export function grouped(items: ContentItem[]): { title: string; items: ContentItem[] }[] {
  const by = new Map<string, ContentItem[]>();
  for (const item of items) {
    const title = item.group ?? '';
    by.set(title, [...(by.get(title) ?? []), item]);
  }
  return [...by].map(([title, list]) => ({ title, items: list }));
}

export function Panels({ panels }: { panels: ContainerModule[] }) {
  const [open, setOpen] = useState<string>();
  const current = panels.find(p => p.moduleId === open) ?? panels[0];
  if (!current) return null;
  return (
    <View>
      <View style={styles.tabs}>
        <Wrap>{panels.map(p => <Chip key={p.moduleId} label={p.title ?? ''} on={p === current} onPress={() => setOpen(p.moduleId)} />)}</Wrap>
      </View>
      {grouped(current.items ?? []).map(g => (
        <ModuleRow key={`${current.moduleId}-${g.title}`} module={{ ...current, title: g.title, items: g.items }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ tabs: { paddingHorizontal: spacing.l } });
