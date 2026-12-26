/** A screen gathered into panels (the server's `panel_*` modules): one tab each, with sub-headings. */
import { useState } from 'react';
import { View } from 'react-native';
import { useRoomy } from '@/theme/roomy';
import type { ContainerModule, ContentItem } from '@/types/content';
import { ModuleRow, moduleParts } from './ModuleRow';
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
  const { large, gutter } = useRoomy();
  const current = panels.find(p => p.moduleId === open) ?? panels[0];
  if (!current) return null;
  // On a large screen an advert alone on a line looks stranded, so it joins the tiles before it.
  const groups = grouped(current.items ?? []).reduce<ReturnType<typeof grouped>>((all, g) => {
    const last = all[all.length - 1];
    if (large && !g.title && last) last.items = [...last.items, ...g.items];
    else all.push(g);
    return all;
  }, []);
  return (
    <View>
      <View style={{ paddingHorizontal: gutter }}>
        <Wrap>{panels.map(p => <Chip key={p.moduleId} label={p.title ?? ''} on={p === current} onPress={() => setOpen(p.moduleId)} />)}</Wrap>
      </View>
      {groups.map(g => (
        <ModuleRow key={`${current.moduleId}-${g.title}`} module={{ ...current, title: g.title, items: g.items }} />
      ))}
    </View>
  );
}

type Roomy = ReturnType<typeof useRoomy>;

/** The panel's tabs, as one row of a windowed screen. */
export function PanelTabs({ panels, current, onOpen }: { panels: ContainerModule[]; current: ContainerModule; onOpen: (id: string | undefined) => void }) {
  const { gutter } = useRoomy();
  return (
    <View style={{ paddingHorizontal: gutter }}>
      <Wrap>{panels.map(p => <Chip key={p.moduleId} label={p.title ?? ''} on={p === current} onPress={() => onOpen(p.moduleId)} />)}</Wrap>
    </View>
  );
}

/** The open panel's groups cut into slices of whole rows, for a screen whose list draws only what is near the viewport. */
export function panelParts(current: ContainerModule, r: Roomy) {
  const groups = grouped(current.items ?? []).reduce<ReturnType<typeof grouped>>((all, g) => {
    const last = all[all.length - 1];
    if (r.large && !g.title && last) last.items = [...last.items, ...g.items];
    else all.push(g);
    return all;
  }, []);
  return groups.flatMap(g => moduleParts({ ...current, title: g.title, items: g.items }, r).map(x => ({ ...x, key: `${current.moduleId}-${x.key}` })));
}
