/** Fan rooms: a creator's watch-along room for one match, with a join code, a live pick table, chat, pins and shout-outs. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { enc } from '@/social/api';

export interface FanRoom {
  roomId: string; name: string; tagline?: string; brand?: { color?: string; logoUrl?: string; bannerUrl?: string; handle?: string }; hostId: string; hostName?: string;
  matchId: string; members: number; status: string; maxMembers?: number; code?: string; shareUrl?: string; sponsor?: { name: string; reward?: string; cta?: string; url?: string } | null;
}
export interface Row { userId: string; rank: number; rankChange: number; displayName?: string; avatarUrl?: string | null; net: number; correct: number; missed: number; open: number; atStake: number; captain?: string | null; isHost: boolean }
export interface Msg { id: string; user_id: string; display_name?: string; text?: string; created_at: string; kind?: string; pick?: { label?: string } | null; gift?: unknown }
export interface Feed { room: FanRoom; pinned: Msg[]; shoutouts: Msg[]; items: Msg[] }
export interface Board { room: FanRoom; items: Row[]; me?: Row | null }

export const useRoomPreview = (code: string) => useQuery({ queryKey: ['fanroom', 'preview', code], queryFn: () => api<FanRoom>(`/fanrooms/code/${enc(code)}`), enabled: code.trim().length >= 4, retry: false });
export const useMyRooms = (on: boolean) => useQuery({ queryKey: ['fanroom', 'mine'], queryFn: async () => (await api<{ items: FanRoom[] }>('/fanrooms/mine')).items ?? [], enabled: on, retry: false });
export const useRoomFeed = (id: string) => useQuery({ queryKey: ['fanroom', id, 'feed'], queryFn: () => api<Feed>(`/fanrooms/${enc(id)}/feed`), refetchInterval: 4000, retry: false });
export const useRoomBoard = (id: string) => useQuery({ queryKey: ['fanroom', id, 'board'], queryFn: () => api<Board>(`/fanrooms/${enc(id)}/leaderboard`), refetchInterval: 15000, retry: false });
