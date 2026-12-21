/** What to play when a video finishes: the one after it in its row, else from another row. */
import { useQueries } from '@tanstack/react-query';
import { api, useLayout } from '@/api/client';
import type { ContainerResponse, ContentItem } from '@/types/content';

const playable = (i: ContentItem) =>
  !!i.contentId && !!i.info?.primaryUrl && !i.ad && !i.gameId && !i.info.isLocked && !i.info.isLive;

export function nextAfter(containers: (ContainerResponse | undefined)[], moduleId: string, contentId: string): ContentItem | undefined {
  const rows = containers.flatMap(c => c?.modules ?? []).map(m => ({
    id: m.moduleId,
    items: (m.items ?? []).map(i => ({ ...i, moduleId: i.moduleId ?? m.moduleId })),
  }));
  const own = rows.find(r => r.id === moduleId);
  const at = own?.items.findIndex(i => i.contentId === contentId) ?? -1;
  // After this one, then round to the start of the row.
  const row = own ? [...own.items.slice(at + 1), ...own.items.slice(0, Math.max(at, 0))] : [];
  return [...row, ...rows.flatMap(r => r.items)].find(i => i.contentId !== contentId && playable(i));
}

/** Asked for only once it is needed; screens already visited are not fetched again. */
export function useNextVideo(moduleId: string | undefined, contentId: string | undefined, wanted: boolean) {
  const layout = useLayout({ enabled: wanted });
  const ids = (layout.data?.navigation?.items ?? []).map(i => i.containerId).filter((id): id is string => !!id);
  const containers = useQueries({
    queries: (wanted ? ids : []).map(id => ({
      queryKey: ['container', id],
      queryFn: () => api.getContainer(id),
      staleTime: 5 * 60 * 1000,
    })),
  });
  if (!wanted || !moduleId || !contentId) return undefined;
  return nextAfter(containers.map(q => q.data), moduleId, contentId);
}
