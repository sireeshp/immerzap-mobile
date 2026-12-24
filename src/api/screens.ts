/** The server's screens (`GET /screens`): title, layout, the feature they belong to and the modules to draw. */
import { useQuery } from '@tanstack/react-query';
import { api } from './http';

export interface ScreenModule { type: string; dataUrl?: string; fields?: string[] }
export interface ServerScreen {
  screenId: string; title?: string; description?: string; layout?: string; feature?: string | null;
  requiresAuth?: boolean; emptyMessage?: string; enabled?: boolean; modules: ScreenModule[];
}

export function useScreens() {
  return useQuery({
    queryKey: ['screens', 'all'],
    queryFn: async () => (await api<{ screens?: ServerScreen[] }>('/screens')).screens ?? [],
    staleTime: 5 * 60 * 1000,
  });
}
