/** One game: how it is played, and opening a room for it. */
import { Image } from 'expo-image';
import { radius } from '@/theme/tokens';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api, ApiError } from '@/api/http';
import { Body, Button, Chip, go, Heading, Loading, Muted, Problem, requireSignIn, Screen, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct } from '@/social/api';
import { flatCatalog, flatRules, startingBots, type Catalog, type Room } from '@/shows/api';

export default function ShowGameScreen() {
  const { gameId } = useLocalSearchParams<{ gameId: string }>();
  const { signedIn } = useSession();
  const catalog = useQuery({ queryKey: ['show-catalog'], queryFn: () => api<Catalog>('/game-shows/catalog'), select: flatCatalog });
  const game = catalog.data?.items.find(g => g.gameId === gameId);
  const packs = useQuery({ queryKey: ['show-packs', gameId], queryFn: () => api<{ items: { packId: string; title: string }[] }>(`/game-shows/${enc(gameId)}/content-packs`) });
  const [region, setRegion] = useState('global');
  const [language, setLanguage] = useState('en');
  const rules = useQuery({ queryKey: ['show-rules', gameId, language], queryFn: () => api<{ howToPlay: string }>(`/game-shows/${enc(gameId)}/rules?lang=${language}`) });
  const [bots, setBots] = useState<number>();
  const [pack, setPack] = useState('');
  const [open, setOpen] = useState(false);
  const act = useAct();

  if (!game) return <Screen title="Game">{catalog.error ? <Problem error={catalog.error} /> : <Loading />}</Screen>;
  // Enough computer players to start alone, unless the person chooses otherwise.
  const fill = bots ?? startingBots(game);
  const create = () => requireSignIn(signedIn) && act.mutate(async () => {
    const room = await api<Room>('/game-shows/rooms', { body: { gameId, bots: fill, region, language, contentPackIds: pack ? [pack] : [], ...(open ? { public: true } : {}) } });
    router.push(`/shows/room/${enc(room.roomId)}` as never);
  });
  const openField = catalog.data!.roomFields?.find(f => f.key === 'public');
  const needsAge = game.minimumAge >= 18 && act.error instanceof ApiError && act.error.status === 403;

  return (
    <Screen title={game.title}>
      {game.imageUrl ? <Image source={{ uri: game.imageUrl }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md }} contentFit="cover" /> : null}
      <Body>{flatRules(gameId, language) ?? rules.data?.howToPlay ?? game.howToPlay}</Body>
      <Muted>{game.minPlayers}-{game.maxPlayers} players · about {game.durationMinutes} min · {game.minimumAge}+ · free, no money</Muted>
      {game.crossPlay === 'headset_to_play' ? <Muted>Playing this one needs a headset. On your phone you can host and watch.</Muted> : null}
      {game.touchEdition ? <Heading>Touch Edition</Heading> : null}
      {game.controls ? <Muted>{`On a phone: ${game.controls.touch}. Scores are also ranked separately for phones and headsets.`}</Muted> : null}
      <Heading>Questions from</Heading>
      <Wrap>{Object.entries(catalog.data!.regions).map(([id, name]) => <Chip key={id} label={name} on={region === id} onPress={() => setRegion(id)} />)}</Wrap>
      <Heading>Language of the instructions</Heading>
      <Wrap>{Object.entries(catalog.data!.languages).map(([id, name]) => <Chip key={id} label={name} on={language === id} onPress={() => setLanguage(id)} />)}</Wrap>
      {packs.data?.items.length ? (
        <>
          <Heading>Extra content</Heading>
          <Wrap>{packs.data.items.map(p => <Chip key={p.packId} label={p.title} on={pack === p.packId} onPress={() => setPack(pack === p.packId ? '' : p.packId)} />)}</Wrap>
        </>
      ) : null}
      <Heading>Computer players</Heading>
      <Wrap>{[...new Set([0, fill, 1, 3, 5, 11])].filter(n => n < game.maxPlayers).sort((x, y) => x - y).map(n => <Chip key={n} label={String(n)} on={fill === n} onPress={() => setBots(n)} />)}</Wrap>
      {openField ? (
        <>
          <Wrap><Chip label={openField.label} on={open} onPress={() => setOpen(!open)} /></Wrap>
          {openField.help ? <Muted>{openField.help}</Muted> : null}
        </>
      ) : null}
      <Problem error={act.error} />
      {needsAge ? <Button secondary label="VERIFY MY AGE" onPress={() => go('/account/verify')} /> : null}
      <Button label="CREATE A ROOM" busy={act.isPending} onPress={create} />
    </Screen>
  );
}
