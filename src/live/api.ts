/** Who is live, and how a person goes live. The server decides who may; the app draws what it is sent. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { useSession } from '@/state/session';
import type { ContentItem } from '@/types/content';

export interface LiveNow {
  items: ContentItem[];
  sports?: { id: string; live: number }[];
  games?: { id: string; live: number }[];
  goLive?: { label?: string; action?: unknown };
}
export const useLiveNow = (sport?: string, game?: string) =>
  useQuery({
    queryKey: ['live-now', sport ?? '', game ?? ''],
    queryFn: () => api<LiveNow>(`/live/now${sport || game ? `?${[sport && `sport=${encodeURIComponent(sport)}`, game && `game=${encodeURIComponent(game)}`].filter(Boolean).join('&')}` : ''}`),
    refetchInterval: 30_000,
  });

export const useCanGoLive = () => {
  const { signedIn } = useSession();
  return useQuery({ queryKey: ['live-eligibility', signedIn], queryFn: () => api<{ eligible?: boolean; allowed?: boolean; message?: string; reason?: string }>('/live/eligibility'), enabled: signedIn, retry: false });
};

export type LiveSource = 'camera' | 'screen' | 'obs';
export interface Published { token: string; url: string; room?: string; source?: LiveSource; sources?: string[] }

/** Makes the stream, gets the publish token, and starts it. OBS has its own address and key from the create answer. */
export async function goLive(body: { title: string; sport?: string; game?: string; matchId?: string; source: LiveSource; visibility: string; rightsConfirmed: boolean }) {
  const made = await api<{ id?: string; streamId?: string; publish?: { rtmpUrl?: string; streamKey?: string } }>('/live/streams', { body });
  const id = made.id ?? made.streamId!;
  if (body.source === 'obs') return { id, obs: made.publish };
  const token = await api<Published>(`/live/streams/${encodeURIComponent(id)}/publish-token`, { method: 'POST' })
    .catch(() => api<Published>(`/live/streams/${encodeURIComponent(id)}/publish-token`));
  await api(`/live/streams/${encodeURIComponent(id)}/start`, { method: 'POST' });
  return { id, call: { url: token.url, token: token.token, source: body.source } };
}
