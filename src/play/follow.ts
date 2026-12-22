/** Following a match: its start, goals, wickets and the final score arrive as alerts. The server has no "am I following" answer yet, so this phone remembers what it set. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '@/api/http';
import { useSession } from '@/state/session';

const key = (userId: string | undefined, matchId: string) => `immerzap_follow.${userId}.${matchId}`;
const path = (matchId: string) => `/betting/matches/${encodeURIComponent(matchId)}/follow`;

/** Placing a bet follows the match on the server; remember it here too. */
export const rememberFollowing = (userId: string | undefined, matchIds: string[]) =>
  Promise.all(matchIds.map(id => AsyncStorage.setItem(key(userId, id), '1').catch(() => undefined)));

export function useFollow(matchId: string | undefined, serverSays?: boolean) {
  const { user } = useSession();
  const [on, setOn] = useState<boolean>(!!serverSays);
  useEffect(() => {
    if (serverSays !== undefined) { setOn(serverSays); return; }
    if (!matchId || !user) return;
    AsyncStorage.getItem(key(user.userId, matchId)).then(v => setOn(v === '1')).catch(() => undefined);
  }, [matchId, user, serverSays]);
  const toggle = useMutation({
    mutationFn: async () => {
      const next = !on;
      await api(path(matchId!), { method: next ? 'POST' : 'DELETE' });
      await (next ? AsyncStorage.setItem(key(user?.userId, matchId!), '1') : AsyncStorage.removeItem(key(user?.userId, matchId!))).catch(() => undefined);
      return next;
    },
    onSuccess: setOn,
  });
  return { on, toggle };
}
