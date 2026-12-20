/** Keeps the live connection open while signed in: friends see you online, and casino wins arrive. */
import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { sendPresence, useChannel } from '@/api/realtime';
import { useSession } from '@/state/session';

// The sections friends can be told about. Everything else is just "online".
const SECTIONS: [string, string, string][] = [
  ['/casino', 'casino', 'Casino'], ['/betting', 'betting', 'Betting'], ['/shows', 'game', 'Game shows'], ['/host', 'watching', 'A match'],
  ['/fantasy', 'game', 'Fantasy'], ['/games', 'game', "Friends' games"], ['/detail', 'watching', 'Watching'],
  ['/watch', 'watching', 'A watch party'], ['/shop', 'shop', 'Shop'],
];

export const activityFor = (path: string) => {
  const found = SECTIONS.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`));
  return found ? { type: found[1], name: found[2] } : null;
};

export function Live() {
  const { user } = useSession();
  const client = useQueryClient();
  const path = usePathname();
  const [front, setFront] = useState(true);
  useEffect(() => {
    const change = AppState.addEventListener('change', s => setFront(s !== 'background'));
    return () => change.remove();
  }, []);
  // Dropped in the background, so nobody shows as online with the phone away.
  useChannel(front && user ? `user:${user.userId}` : undefined, frame => {
    if (frame.type === 'casino_result') client.invalidateQueries({ queryKey: ['live-table'] });
  });
  useEffect(() => { sendPresence(activityFor(path)); }, [path]);
  return null;
}
