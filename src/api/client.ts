import Constants from 'expo-constants';
import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import type {
  AppLayout,
  ContainerResponse,
  ContentDetail,
} from '@/types/content';
import { getSessionSync, getSession } from '@/state/session';
import { cached, readCache } from './diskCache';

const API_BASE: string =
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ??
  'https://immerzap-api-196947594622.us-central1.run.app/api';

class ApiError extends Error {
  public status: number;
  public body?: string;
  constructor(status: number, message: string, body?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

async function request<T>(path: string, init?: RequestInit & { signal?: AbortSignal }): Promise<T> {
  // Hydrate from secure store on first call; cheap after.
  const s = await getSession();
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-User-Token': s.token,
      'X-User-Region': s.region,
      'X-User-Tier': s.tier,
      'X-User-Age-Verified': String(s.ageVerified),
      'X-App-Version': Constants.expoConfig?.version ?? '0.1.0',
      'X-App-Platform': 'mobile',
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new ApiError(res.status, `${res.status} ${res.statusText} on ${url}`, body);
  }
  return (await res.json()) as T;
}

// ─────────────────────────────────────────────────────────────────────────────
//  ENDPOINTS
// ─────────────────────────────────────────────────────────────────────────────

export const api = {
  getLayout: (signal?: AbortSignal) => request<AppLayout>('/app/layout', { signal }),
  getContainer: (containerId: string, signal?: AbortSignal) =>
    request<ContainerResponse>(`/containers/${encodeURIComponent(containerId)}`, { signal }),
  getContainerByUrl: (fullUrl: string, signal?: AbortSignal) =>
    request<ContainerResponse>(fullUrl, { signal }),
  getContentDetail: (moduleId: string, contentId: string, signal?: AbortSignal) =>
    request<ContentDetail>(
      `/content/${encodeURIComponent(moduleId)}/${encodeURIComponent(contentId)}/detail`,
      { signal },
    ),
  postEvents: (events: any[]) =>
    request<{ ok: boolean }>('/events', {
      method: 'POST',
      body: JSON.stringify({ events }),
    }),
};

// ─────────────────────────────────────────────────────────────────────────────
//  REACT QUERY HOOKS
// ─────────────────────────────────────────────────────────────────────────────

export function useLayout(options?: Partial<UseQueryOptions<AppLayout>>) {
  return useQuery<AppLayout>({
    queryKey: ['layout'],
    queryFn: ({ signal }) => api.getLayout(signal),
    staleTime: 5 * 60 * 1000,
    ...options,
  });
}

export function useContainer(
  containerId: string | undefined,
  options?: Partial<UseQueryOptions<ContainerResponse>>,
) {
  return useQuery<ContainerResponse>({
    queryKey: ['container', containerId],
    queryFn: ({ signal }) =>
      cached(`container-${containerId}`, api.getContainer(containerId!, signal)),
    // Show the saved copy immediately, then refresh it (updatedAt 0 = stale).
    initialData: () => readCache<ContainerResponse>(`container-${containerId}`),
    initialDataUpdatedAt: 0,
    enabled: !!containerId,
    staleTime: 60 * 1000,
    ...options,
  });
}

export function useContentDetail(
  moduleId: string | undefined,
  contentId: string | undefined,
  options?: Partial<UseQueryOptions<ContentDetail>>,
) {
  return useQuery<ContentDetail>({
    queryKey: ['detail', moduleId, contentId],
    queryFn: ({ signal }) =>
      cached(`detail-${moduleId}-${contentId}`, api.getContentDetail(moduleId!, contentId!, signal)),
    initialData: () => readCache<ContentDetail>(`detail-${moduleId}-${contentId}`),
    initialDataUpdatedAt: 0,
    enabled: !!moduleId && !!contentId,
    staleTime: 60 * 1000,
    ...options,
  });
}

/** Hook that refetches a panel's dataUrl at refreshSec interval. */
export function usePanelData(
  dataUrl: string | undefined,
  refreshSec: number | undefined,
  options?: Partial<UseQueryOptions<any>>,
) {
  return useQuery<any>({
    queryKey: ['panel', dataUrl],
    queryFn: async ({ signal }) => {
      if (!dataUrl) return null;
      const url = dataUrl.startsWith('http') ? dataUrl : `${API_BASE}${dataUrl}`;
      const s = getSessionSync();
      const res = await fetch(url, {
        signal,
        headers: {
          Accept: 'application/json',
          'X-User-Token': s.token,
          'X-User-Region': s.region,
          'X-User-Tier': s.tier,
        },
      });
      if (!res.ok) throw new ApiError(res.status, `${res.status} on ${url}`);
      return res.json();
    },
    enabled: !!dataUrl,
    refetchInterval: refreshSec && refreshSec > 0 ? refreshSec * 1000 : false,
    ...options,
  });
}

export { ApiError, API_BASE };
