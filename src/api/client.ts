import Constants from 'expo-constants';
import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import type {
  AppLayout,
  ContainerResponse,
  ContentDetail,
} from '@/types/content';

const API_BASE: string =
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ??
  'https://immerzap-api-196947594622.us-central1.run.app/api';

class ApiError extends Error {
  constructor(public status: number, message: string, public body?: string) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      // Match Unity client headers so the server's region/tier filtering works
      'X-User-Region': 'US',
      'X-User-Tier': 'free',
      'X-User-Age-Verified': '1',
      'X-App-Version': '0.1.0',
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
  getLayout: () => request<AppLayout>('/app/layout'),
  getContainer: (containerId: string) =>
    request<ContainerResponse>(`/containers/${encodeURIComponent(containerId)}`),
  getContentDetail: (moduleId: string, contentId: string) =>
    request<ContentDetail>(
      `/content/${encodeURIComponent(moduleId)}/${encodeURIComponent(contentId)}/detail`,
    ),
};

// ─────────────────────────────────────────────────────────────────────────────
//  REACT QUERY HOOKS
// ─────────────────────────────────────────────────────────────────────────────

export function useLayout(options?: Partial<UseQueryOptions<AppLayout>>) {
  return useQuery<AppLayout>({
    queryKey: ['layout'],
    queryFn: api.getLayout,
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
    queryFn: () => api.getContainer(containerId!),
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
    queryFn: () => api.getContentDetail(moduleId!, contentId!),
    enabled: !!moduleId && !!contentId,
    staleTime: 60 * 1000,
    ...options,
  });
}

export { ApiError, API_BASE };
