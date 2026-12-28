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
import { GuideCard } from '@/shows/Guide';
import { flatCatalog, flatRules, startingBots, type Catalog, type Guide, type Room, type Tier } from '@/shows/api';
import { tr } from '@/i18n/tr';
import { chosenLanguage } from '@/i18n/language';
import { CreateRoom, type RoomSetup } from '@/shows/CreateRoom';
import { DailyCard } from '@/shows/Daily';
import { RankCard, useRank } from '@/shows/Rank';

const catalogTiers = (c?: Catalog): Tier[] => c?.entryTiers ?? [];

export default function ShowGameScreen() {
  const { gameId } = useLocalSearchParams<{ gameId: string }>();
  const { signedIn } = useSession();
  const catalog = useQuery({ queryKey: ['show-catalog'], queryFn: () => api<Catalog>('/game-shows/catalog'), select: flatCatalog });
  const game = catalog.data?.items.find(g => g.gameId === gameId);
  const packs = useQuery({ queryKey: ['show-packs', gameId], queryFn: () => api<{ items: { packId: string; title: string }[] }>(`/game-shows/${enc(gameId)}/content-packs`) });
  const [region, setRegion] = useState('global');
  // Instructions and the room start in the language this person chose; they can still pick another.
  const [language, setLanguage] = useState(() => (chosenLanguage() ?? 'en').split('-')[0]!);
  const rules = useQuery({ queryKey: ['show-rules', gameId, language], queryFn: () => api<{ howToPlay: string; guide?: Guide }>(`/game-shows/${enc(gameId)}/rules?lang=${language}`) });
  const [bots, setBots] = useState<number>();
  const [pace, setPace] = useState<'relaxed' | 'standard' | 'quick'>('standard');
  const [difficulty, setDifficulty] = useState<'quick' | 'standard' | 'expert'>('standard');
  const [table, setTable] = useState(0);
  const mine = useQuery({ queryKey: ['points'], queryFn: () => api<{ points: number; entryTiers?: Tier[]; offer?: { reason: string } | null }>('/points'), enabled: signedIn, retry: false });
  // Paid tables are for verified adults: everyone else sees Practice only, and the server refuses the rest anyway.
  const { user } = useSession();
  const all = mine.data?.entryTiers ?? catalogTiers(catalog.data);
  // The server says which tables are locked for this account and why; without that, judge by the account's own flag.
  const locked = (t: Tier) => (t.locked !== undefined ? t.locked : !!t.points && !user?.age_verified);
  const tiers = all.filter(t => !locked(t));
  const lockedWhy = all.find(locked)?.lockedReason;
  const tier = tiers.find(t => t.points === table);
  const [pack, setPack] = useState('');
  const [open, setOpen] = useState(false);
  const [trapSetup, setTrapSetup] = useState(false);
  const act = useAct();
  const rank = useRank(String(gameId ?? ''));

  if (!game) return <Screen title={tr('Game')}>{catalog.error ? <Problem error={catalog.error} /> : <Loading />}</Screen>;
  // Enough computer players to start alone, unless the person chooses otherwise.
  const fill = bots ?? startingBots(game);
  const create = () => requireSignIn(signedIn) && act.mutate(async () => {
    const room = await api<Room>('/game-shows/rooms', { body: { gameId, bots: fill, region, language, ...(gameId === 'secret_circle' ? { difficulty } : {}), ...(gameId === 'invisible_hand' ? { pace } : {}), ...(table ? { entryPoints: table } : {}), contentPackIds: pack ? [pack] : [], ...(open ? { public: true } : {}) } });
    router.push(`/shows/room/${enc(room.roomId)}` as never);
  });
  const playNow = () => requireSignIn(signedIn) && act.mutate(async () => {
    const room = await api<Room>(game.playNow!, { body: { gameId, region, language, ...(gameId === 'invisible_hand' ? { pace } : {}), ...(gameId === 'secret_circle' ? { difficulty, ...(bots !== undefined ? { bots: Math.max(1, bots) } : {}) } : {}), ...(table ? { entryPoints: table } : {}) } });
    router.push(`/shows/room/${enc(room.roomId)}` as never);
  });
  const createTrap = (x: RoomSetup) => requireSignIn(signedIn) && act.mutate(async () => {
    const room = await api<Room>('/game-shows/rooms', { body: { gameId, bots: x.ai, maxPlayers: x.seats, pace: x.pace, region, language, public: x.isPublic, ranked: x.ranked, ...(x.surprise ? { aiSurprise: true } : { aiSeats: x.aiSeats }) } });
    router.push(`/shows/room/${enc(room.roomId)}` as never);
  });
  const openField = catalog.data!.roomFields?.find(f => f.key === 'public');
  const needsAge = game.minimumAge >= 18 && act.error instanceof ApiError && act.error.status === 403;

  if (gameId === 'majority_trap' && trapSetup) {
    return (
      <Screen title={game.title}>
        <CreateRoom title={game.title} busy={act.isPending} error={act.error ? (act.error as Error).message : undefined} onCreate={createTrap} />
      </Screen>
    );
  }

  return (
    <Screen title={game.title}>
      {game.imageUrl ? <Image source={{ uri: game.imageUrl }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md }} contentFit="cover" /> : null}
      <Body>{flatRules(gameId, language) ?? rules.data?.howToPlay ?? game.howToPlay}</Body>
      <GuideCard guide={rules.data?.guide ?? game.guide} />
      {rank.data ? <RankCard rank={rank.data} title={tr('Your league')} /> : null}
      {gameId === 'majority_trap' ? <DailyCard /> : null}
      {rank.data ? <Button secondary label={tr('MY RESULTS, RANKS AND COLLECTION')} onPress={() => go('/shows/results')} /> : null}
      <Muted>{game.minPlayers}-{game.maxPlayers} {tr('players · about')} {game.durationMinutes} {tr('min ·')} {game.minimumAge}{tr('+ · free, no money')}</Muted>
      {game.crossPlay === 'headset_to_play' ? <Muted>{tr('Playing this one needs a headset. On your phone you can host and watch.')}</Muted> : null}
      {game.touchEdition ? <Heading>{tr('Touch Edition')}</Heading> : null}
      {game.controls ? <Muted>{`On a phone: ${game.controls.touch}. Scores are also ranked separately for phones and headsets.`}</Muted> : null}
      {signedIn && all.some(locked) ? <Muted>{lockedWhy || 'Paid tables are for verified adults. Practice is free.'}</Muted> : null}
      {tiers.length > 1 ? (
        <>
          <Heading>{tr('Table')}</Heading>
          <Wrap>{tiers.map(t => <Chip key={t.points} label={t.points ? `${t.name} · ${t.points} points` : t.name} on={table === t.points} onPress={() => setTable(t.points)} />)}</Wrap>
          {tier?.blurb ? <Muted>{tier.blurb}</Muted> : null}
          {tier?.adultsOnly ? <Muted>{tr('Paid tables are for verified adults. Play points have no cash value.')}</Muted> : null}
          {tier && tier.canAfford === false ? (
            <>
              <Muted>{`You need ${tier.points} points for this table.`}</Muted>
              <Button secondary label={tr('GET POINTS')} onPress={() => go('/points')} />
            </>
          ) : null}
        </>
      ) : null}
      <Heading>{tr('Questions from')}</Heading>
      <Wrap>{Object.entries(catalog.data!.regions).map(([id, name]) => <Chip key={id} label={name} on={region === id} onPress={() => setRegion(id)} />)}</Wrap>
      <Heading>{tr('Language of the instructions')}</Heading>
      <Wrap>{Object.entries(catalog.data!.languages).map(([id, name]) => <Chip key={id} label={name} on={language === id} onPress={() => setLanguage(id)} />)}</Wrap>
      {packs.data?.items.length ? (
        <>
          <Heading>{tr('Extra content')}</Heading>
          <Wrap>{packs.data.items.map(p => <Chip key={p.packId} label={p.title} on={pack === p.packId} onPress={() => setPack(pack === p.packId ? '' : p.packId)} />)}</Wrap>
        </>
      ) : null}
      <Heading>{tr('AI players')}</Heading>
      <Wrap>{[...new Set([0, fill, 1, 3, 5, 11])].filter(n => n < game.maxPlayers).sort((x, y) => x - y).map(n => <Chip key={n} label={String(n)} on={fill === n} onPress={() => setBots(n)} />)}</Wrap>
      {gameId === 'invisible_hand' ? (
        <>
          <Heading>{tr('Pace')}</Heading>
          <Wrap>{(['relaxed', 'standard', 'quick'] as const).map(x => <Chip key={x} label={tr(x[0]!.toUpperCase() + x.slice(1))} on={pace === x} onPress={() => setPace(x)} />)}</Wrap>
        </>
      ) : null}
      {gameId === 'secret_circle' ? (
        <>
          <Heading>{tr('How clever the AI players are')}</Heading>
          <Wrap>{(['quick', 'standard', 'expert'] as const).map(d => <Chip key={d} label={tr(d[0].toUpperCase() + d.slice(1))} on={difficulty === d} onPress={() => setDifficulty(d)} />)}</Wrap>
        </>
      ) : null}
      {openField ? (
        <>
          <Wrap><Chip label={openField.label} on={open} onPress={() => setOpen(!open)} /></Wrap>
          {openField.help ? <Muted>{openField.help}</Muted> : null}
        </>
      ) : null}
      <Problem error={act.error} />
      {mine.data?.offer ? <Muted>{mine.data.offer.reason}</Muted> : null}
      {needsAge ? <Button secondary label={tr('VERIFY MY AGE')} onPress={() => go('/account/verify')} /> : null}
      {game.playNow && game.crossPlay !== 'headset_to_play' ? <Button label={tr('PLAY NOW WITH AI PLAYERS')} busy={act.isPending} disabled={tier?.canAfford === false} onPress={playNow} /> : null}
      <Button secondary={!!game.playNow} label={tr('CREATE A ROOM')} busy={act.isPending} disabled={tier?.canAfford === false} onPress={gameId === 'majority_trap' ? () => setTrapSetup(true) : create} />
    </Screen>
  );
}
