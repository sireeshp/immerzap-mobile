/** The page a friend's invite link opens: remember who invited them, then go to sign-in. */
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Loading, Screen } from '@/components/ui';
import { rememberInvite } from '@/auth/invite';
import { rememberCreator } from '@/share/api';
import { tr } from '@/i18n/tr';

const roomPath = (kind: string, room: string) => {
  const id = encodeURIComponent(room);
  return kind === 'game' ? `/shows/room/${id}` : kind === 'fanroom' ? `/fanroom/join?code=${id}` : kind === 'challenge' ? '/predict/community' : `/rooms/session/${id}`;
};

export default function Join() {
  const { ref, creator, match, room, kind } = useLocalSearchParams<{ ref?: string; creator?: string; match?: string; room?: string; kind?: string }>();
  useEffect(() => {
    (async () => { if (ref) await rememberInvite(String(ref));
      // A creator's own link: the server pays them a share of what this person buys.
      if (creator) await rememberCreator(String(creator)); // The link may also point at a match or a room: go there once they are in.
      if (creator && !match && !room) { router.replace(`/league/${encodeURIComponent(String(creator))}` as Href); return; }
      const next = match ? `/match/${encodeURIComponent(String(match))}` : room ? roomPath(String(kind ?? ''), String(room)) : '';
      router.replace((next ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in') as Href); })();
  }, [ref, creator, match, room, kind]);
  return <Screen title={tr('Welcome')}><Loading /></Screen>;
}
