import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import Constants from 'expo-constants';
import type {
  AppLayout,
  ContainerResponse,
  ContentDetail,
} from '@/types/content';
import { cached, readCache } from './diskCache';
import { api as http, ApiError } from './http';

// A white-label build names its partner here (app.json → expo.extra.tenant).
const TENANT = (Constants.expoConfig?.extra as { tenant?: string } | undefined)?.tenant;

/** The server's event shape (analytics_api.py). At most 100 a call. */
export interface AnalyticsEvent {
  event_id: string;
  event_name: string;
  session_id?: string;
  occurred_at: number;
  device_id?: string;
  platform?: string;
  surface?: string;
  content_context?: string;
  category: 'behavioural' | 'brand' | 'performance';
  props?: Record<string, unknown>;
}

// ─────────────────────────────────────────────────────────────────────────────
//  ENDPOINTS
// ─────────────────────────────────────────────────────────────────────────────

export const api = {
  getLayout: (signal?: AbortSignal) => http<AppLayout>('/app/layout', { signal, headers: TENANT ? { 'X-Tenant': TENANT } : undefined }),
  getContainer: (containerId: string, signal?: AbortSignal) =>
    http<ContainerResponse>(`/containers/${encodeURIComponent(containerId)}`, { signal }),
  getContainerByUrl: (fullUrl: string, signal?: AbortSignal) =>
    http<ContainerResponse>(fullUrl, { signal }),
  getContentDetail: (moduleId: string, contentId: string, signal?: AbortSignal) =>
    http<ContentDetail>(
      `/content/${encodeURIComponent(moduleId)}/${encodeURIComponent(contentId)}/detail`,
      { signal },
    ),
  postEvents: (events: AnalyticsEvent[]) => http('/events/batch', { body: { events } }),
};

// ─────────────────────────────────────────────────────────────────────────────
//  REACT QUERY HOOKS
// ─────────────────────────────────────────────────────────────────────────────

export function useLayout(options?: Partial<UseQueryOptions<AppLayout>>) {
  return useQuery<AppLayout>({
    queryKey: ['layout'],
    queryFn: ({ signal }) => cached('layout', api.getLayout(signal)),
    // The menu and screens are there with no network.
    initialData: () => readCache<AppLayout>('layout'),
    initialDataUpdatedAt: 0,
    staleTime: 5 * 60 * 1000,
    ...options,
  });
}

/** The server's on/off list, for buttons that are not part of the layout itself. */
export function useFeatures(): Record<string, boolean> {
  return useLayout().data?.features ?? {};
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
    refetchInterval: q => (q.state.data?.refreshSec ? q.state.data.refreshSec * 1000 : false),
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
    queryFn: ({ signal }) => (dataUrl ? http<any>(dataUrl, { signal }) : null),
    enabled: !!dataUrl,
    refetchInterval: refreshSec && refreshSec > 0 ? refreshSec * 1000 : false,
    ...options,
  });
}

export { ApiError };
