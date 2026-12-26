/**
 * Play beside what is on screen: a drawer under the video, holding the games the
 * server offers for this kind of content. Games open inside it, so the video
 * keeps playing.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useGate } from '@/api/gate';
import { api } from '@/api/http';
import { Sheet } from '@/components/layout';
import { Button, Card, go, Heading, Loading, Muted, Problem } from '@/components/ui';
import { HostPlay } from '@/host/Session';
import { StartHost } from '@/host/Start';
import { useSession } from '@/state/session';
import { enc, useAct } from '@/social/api';
import { flatCatalog, pathFor, startingBots, type Catalog, type Room } from '@/shows/api';
import { RoomPlay } from '@/shows/RoomPlay';
import { playSections, type Manifest, type PlaySection } from './experience';
import { tr } from '@/i18n/tr';

type Open = { kind: 'room'; code: string } | { kind: 'host'; id?: string } | null;

export function PlayDrawer({ contentId, startOpen = false }: { contentId: string; startOpen?: boolean }) {
  const { signedIn } = useSession();
  const gate = useGate();
  const [open, setOpen] = useState<Open>(null);
  const manifest = useQuery({ queryKey: ['experience', contentId], queryFn: () => api<Manifest>(`/content/${enc(contentId)}/experience`), retry: false });
  const menu = useQuery({ queryKey: ['play-menu'], queryFn: () => api<{ sections: PlaySection[] }>('/experience/play-menu'), enabled: !!manifest.data, retry: false });
  const sections = playSections(manifest.data, menu.data?.sections ?? []);
  // Content that offers no play has no drawer.
  if (!manifest.data || !sections) return null;

  return (
    <Sheet title={tr('Play')} startOpen={startOpen} share={0.55}>
      {open ? <Button secondary label={tr('ALL GAMES')} onPress={() => setOpen(null)} /> : null}
      {!signedIn ? (
        <>
          <Muted>{tr('Sign in to play along.')}</Muted>
          <Button label={tr('SIGN IN')} onPress={() => go('/sign-in')} />
        </>
      ) : open?.kind === 'room' ? <RoomPlay key={open.code} code={open.code} embedded />
        : open?.kind === 'host' ? (
          open.id ? <HostPlay id={open.id} onEnd={() => setOpen(null)} />
            : <StartHost onOpen={s => setOpen({ kind: 'host', id: s.sessionId })} />
        ) : (
          <>
            {gate('match_host') && manifest.data.kind === 'sports_match'
              ? <Card icon="sports" title={tr('Match host')} detail={tr('Predictions and quizzes through the match')} onPress={() => setOpen({ kind: 'host' })} /> : null}
            {menu.isLoading ? <Loading /> : null}
            <Games sections={sections} onRoom={code => setOpen({ kind: 'room', code })} />
          </>
        )}
    </Sheet>
  );
}

function Games({ sections, onRoom }: { sections: PlaySection[]; onRoom: (code: string) => void }) {
  const catalog = useQuery({ queryKey: ['show-catalog'], queryFn: () => api<Catalog>('/game-shows/catalog'), select: flatCatalog, retry: false });
  const act = useAct();
  const start = (gameId: string) => act.mutate(async () => {
    const game = catalog.data?.items.find(g => g.gameId === gameId);
    if (!game) return;
    const room = await api<Room>('/game-shows/rooms', { body: { gameId, bots: startingBots(game), region: 'global', language: 'en', contentPackIds: [] } });
    onRoom(room.roomId);
  });
  return (
    <>
      <Problem error={act.error} />
      {sections.map(s => (
        <Card key={s.sectionId} title={s.title}>
          {s.games.map(g => (
            <Button key={g.gameId} secondary label={g.title} disabled={act.isPending || (g.playAt === '/game-shows/rooms' && !catalog.data)}
              onPress={() => (g.playAt === '/game-shows/rooms' ? start(g.gameId) : go(pathFor(g.gameId, g.playAt)))} />
          ))}
        </Card>
      ))}
      {!sections.length ? <Heading>{tr('No games right now')}</Heading> : null}
    </>
  );
}
