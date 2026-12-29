/** The game you were in when you left: remembered on this device, offered again, and dropped once it is over. */
import * as SecureStore from 'expo-secure-store';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api } from '@/api/http';
import { Button, Card, go } from '@/components/ui';
import { useSession } from '@/state/session';
import { forgetContinue, noteContinue } from '@/continue/store';
import { useLanguage } from '@/i18n/language';
import { tr } from '@/i18n/tr';
import type { Room } from './api';

const KEY = 'immerzap_open_game';
type Saved = { code: string; title?: string; userId: string; at: number };

export const rememberGame = (s: Saved) => SecureStore.setItemAsync(KEY, JSON.stringify(s)).catch(() => undefined);
export const forgetGame = () => SecureStore.deleteItemAsync(KEY).catch(() => undefined);
async function saved(userId: string): Promise<Saved | undefined> {
  try {
    const s: Saved = JSON.parse((await SecureStore.getItemAsync(KEY)) ?? 'null');
    // Another account's game, or one left more than a day ago, is not offered.
    return s && s.userId === userId && Date.now() - s.at < 24 * 3600_000 ? s : undefined;
  } catch { return undefined; }
}

/** Kept up to date by the room itself while you are in it. */
export function useRememberGame(room: Room | undefined, me: string, title?: string) {
  const inRoom = !!room && !!room.you;
  const status = room?.status;
  const code = room?.code;
  useEffect(() => {
    if (!code || !me) return;
    if (status === 'finished') { forgetGame(); forgetContinue('game', code); }
    else if (inRoom) { rememberGame({ code, title, userId: me, at: Date.now() }); noteContinue({ kind: 'game', id: code, title: title ?? 'Your game', sub: status === 'playing' ? 'Round in progress' : 'Waiting to start', route: `/shows/room/${encodeURIComponent(code)}` }); }
  }, [code, status, inRoom, me, title]);
}

/** "Resume your game": shown only when the room is still running and you still have a seat in it. */
export function ResumeGame() {
  const { user } = useSession();
  const me = user?.userId ?? '';
  const client = useQueryClient();
  const lang = useLanguage();
  const q = useQuery({
    queryKey: ['resume-game', me, lang],
    enabled: !!me,
    staleTime: 15_000,
    retry: false,
    queryFn: async () => {
      const s = await saved(me);
      if (!s) return null;
      try {
        const r = await api<Room>(`/game-shows/rooms/${encodeURIComponent(s.code)}/state`);
        if (r.status === 'finished' || !r.you) { await forgetGame(); return null; }
        return { ...s, title: r.title ?? s.title, round: r.round, rounds: r.rounds, status: r.status };
      } catch { await forgetGame(); return null; }
    },
  });
  if (!q.data) return null;
  const g = q.data;
  return (
    <Card icon="play-circle-filled" title={tr('Resume your game')}
      detail={[g.title, g.status === 'playing' ? `${tr('Round')} ${g.round}/${g.rounds}` : tr('Waiting to start')].filter(Boolean).join(' · ')}>
      <Button label={tr('RESUME')} onPress={() => go(`/shows/room/${encodeURIComponent(g.code)}`)} />
      <Button secondary label={tr('NOT NOW')} onPress={() => { forgetGame(); client.setQueryData(['resume-game', me, lang], null); }} />
    </Card>
  );
}
