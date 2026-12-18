/** Small shared pieces for the social, talent and room screens. */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/http';
import { useLeaveIfDisabled } from '@/components/ui';
import { useSession } from '@/state/session';

export const enc = encodeURIComponent;
export const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '');

/** One mutation for a screen's buttons; refreshes the given queries afterwards. */
export function useAct(...keys: string[]) {
  const client = useQueryClient();
  const act = useMutation({
    mutationFn: (work: () => Promise<unknown>) => work(),
    onSuccess: () => Promise.all(keys.map(key => client.invalidateQueries({ queryKey: [key] }))),
  });
  useLeaveIfDisabled(act.error);
  return act;
}

/** A list the server pages with `nextPageUrl`. */
export function usePages<T>(key: string[], path: string, field: 'items' | 'posts' = 'items', enabled = true) {
  const query = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => api<Record<string, unknown>>(pageParam),
    initialPageParam: path,
    getNextPageParam: last => (last.nextPageUrl as string | null) ?? undefined,
    enabled,
  });
  return { ...query, items: query.data?.pages.flatMap(p => p[field] as T[]) ?? [] };
}

/** People this account blocked, so their posts and messages are not shown. */
export function useBlocked(): Set<string> {
  const { signedIn } = useSession();
  const blocked = useQuery({
    queryKey: ['blocked'],
    queryFn: () => api<{ items: { userId: string }[] }>('/me/blocked'),
    enabled: signedIn,
  });
  return new Set(blocked.data?.items.map(u => u.userId));
}
