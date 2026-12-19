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
export function usePages<T>(key: string[], path: string, field: 'items' | 'posts' = 'items', enabled = true, refetchInterval?: number) {
  const query = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => api<Record<string, unknown>>(pageParam),
    initialPageParam: path,
    getNextPageParam: last => (last.nextPageUrl as string | null) ?? undefined,
    enabled,
    refetchInterval,
  });
  return { ...query, items: query.data?.pages.flatMap(p => p[field] as T[]) ?? [] };
}

export interface Blocked { userId: string; displayName?: string; handle?: string | null }

/** Everyone this account blocked, following every page. */
export function useBlockedPeople() {
  const { signedIn } = useSession();
  return useQuery({
    queryKey: ['blocked'],
    queryFn: async () => {
      const all: Blocked[] = [];
      let next: string | null = '/me/blocked';
      while (next) {
        const page: { items: Blocked[]; nextPageUrl?: string | null } = await api(next);
        all.push(...page.items);
        next = page.nextPageUrl ?? null;
      }
      return all;
    },
    enabled: signedIn,
  });
}

/** People this account blocked, so their posts and messages are not shown. */
export function useBlocked(): Set<string> {
  return new Set(useBlockedPeople().data?.map(u => u.userId));
}
