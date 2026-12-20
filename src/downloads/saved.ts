/** Replays and downloads noted on the account, so they can be found from any device. */
import { api } from '@/api/http';
import { queryClient } from '@/api/queryClient';
import { getSession } from '@/state/session';

export type SavedList = 'replays' | 'downloads';
export interface SavedItem { contentId: string; title?: string; thumbnailUrl?: string }

const refresh = (list: SavedList) => queryClient.invalidateQueries({ queryKey: [list] });

export async function saveToAccount(list: SavedList, item: SavedItem) {
  await api(`/me/${list}`, { body: { contentId: item.contentId, title: item.title?.slice(0, 200), thumbnailUrl: item.thumbnailUrl?.slice(0, 1000) } });
  await refresh(list);
}

export async function removeFromAccount(list: SavedList, contentId: string) {
  await api(`/me/${list}/${encodeURIComponent(contentId)}`, { method: 'DELETE' });
  await refresh(list);
}

/** For the download button: the file is what matters, so a failure here is not the person's problem. */
export function noteDownload(item: SavedItem, kept: boolean) {
  if (!getSession().token) return;
  (kept ? saveToAccount('downloads', item) : removeFromAccount('downloads', item.contentId)).catch(() => undefined);
}
