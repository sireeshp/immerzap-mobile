/** A game-show room. The server runs the game; this draws it. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useGate } from '@/api/gate';
import { api } from '@/api/http';
import { useRememberGame } from './resume';
import { useChannel } from '@/api/realtime';
import { allowLandscape, GameBoard, LockableScroll, Tabs } from '@/components/layout';
import { Body, Button, Card, Chip, Field, go, Heading, leave, Loading, money, Muted, PlayerPhoto, Problem, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { CreditsFor } from '@/components/Credits';
import { CHIPS_NOTICE } from '@/play/chips';
import { enc, useAct } from '@/social/api';
import { colors, sizes, spacing } from '@/theme/tokens';
import { flatCatalog, label, namer, plainName, type Catalog, type Night, type Room } from './api';
import { POSITIONS } from './Board';
import { Image } from 'expo-image';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Moves, Table } from './Moves';
import { SecretCircle } from './SecretCircle';
import { InvisibleHand } from './InvisibleHand';
import { MajorityTrap } from './MajorityTrap';
import { SafetySheet } from './Safety';
import { GuideCard, HowToPlay } from './Guide';
import { Handoff } from '@/components/Handoff';
import { PeoplePicker } from '@/social/PeoplePicker';
import { LiveCall, type Call } from '@/social/LiveCall';
import { tr } from '@/i18n/tr';

/** What the last phase came to, in words. */
function Reveal({ room, options, title }: { room: Room; options?: string[]; title?: string }) {
  const last = room.lastReveal;
  if (!last) return null;
  const name = namer(room.players);
  const show = (key: string, value: any): string => {
    if ((key === 'answer' || key === 'winner') && typeof value === 'number' && options?.[value]) return options[value];
    // Positions come as numbers for a headset; say where they are on the flat board.
    if (key === 'answer' && room.gameId === 'picture_storm_360') return POSITIONS[value];
    if (key === 'shadowAt') return `column ${value[0] + 1}, row ${value[1] + 1}`;
    if (Array.isArray(value)) return value.map(v => show('', v)).join(', ');
    if (value && typeof value === 'object') {
      const parts = Object.entries(value).filter(([, v]) => v !== null && v !== undefined && v !== '');
      // A record of named parts (accuser, target, correct) reads as "accuser Nova · target Piper"; a map of player to value as "Nova 3, Piper 1".
      const named = parts.every(([k]) => !/^[a-z0-9_-]{16,}$/i.test(k) && !room.players.some(p => p.userId === k));
      return parts.map(([k, v]) => (named ? `${label(k.replace(/([A-Z])/g, ' $1').toLowerCase())} ${show(k, v)}` : `${name(k)} ${show('', v)}`)).join(named ? ' · ' : ', ');
    }
    if (typeof value === 'boolean') return value ? 'yes' : 'no';
    return name(String(value));
  };
  const lines = Object.entries(last.reveal).filter(([k, v]) => !['map', 'cue', 'clues', 'target'].includes(k) && v !== '' && v !== null && !(typeof v === 'object' && !Object.keys(v).length));
  if (!lines.length && !last.out.length) return null;
  return (
    <Card title={title ?? tr('Last turn')}>
      {lines.map(([k, v]) => <Muted key={k}>{label(k.replace(/([A-Z])/g, ' $1').toLowerCase())}: {show(k, v)}</Muted>)}
      {last.out.length ? <Muted>{tr('Out:')} {last.out.map(name).join(', ')}</Muted> : null}
    </Card>
  );
}

interface Badge { collectableId?: string; id?: string; title?: string; name?: string; owned?: boolean }
const idOf = (b: Badge) => b.collectableId ?? b.id ?? b.title ?? '';

/** Badges won in this match: what is owned now that was not when the room opened. */
function Earned({ before }: { before: Set<string> | undefined }) {
  const now = useQuery({ queryKey: ['badges'], queryFn: () => api<{ items: Badge[] }>('/me/collectables'), staleTime: 0 });
  if (!before) return null;
  const won = (now.data?.items ?? []).filter(b => b.owned && !before.has(idOf(b)));
  if (!won.length) return null;
  return <Card title={`You earned: ${won.map(b => b.title ?? b.name).join(', ')}`} onPress={() => go('/badges')} />;
}

const STYLE: Record<string, string> = {
  classic: 'Classic', emoji_decode: 'Emoji decode', real_or_fake: 'Real or fake', higher_or_lower: 'Higher or lower',
  odd_one_out: 'Odd one out', whos_that: 'Who’s that?',
};

/** What kind of question this round is: a label, the art and big emoji when there are any. */
function QuestionStyle({ room }: { room: Room }) {
  const p = room.public;
  if (!p?.style || p.style === 'classic') return p?.emoji ? <Text style={{ fontSize: 56, textAlign: 'center' }}>{p.emoji}</Text> : null;
  return (
    <>
      <Wrap><Chip label={STYLE[p.style] ?? label(String(p.style))} on onPress={() => undefined} /></Wrap>
      {p.imageUrl ? <Image source={p.imageUrl} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 12 }} contentFit="cover" /> : null}
      {p.emoji ? <Text style={{ fontSize: 56, textAlign: 'center' }}>{p.emoji}</Text> : null}
    </>
  );
}

function Results({ room, before }: { room: Room; before?: Set<string> }) {
  const { user } = useSession();
  const [seed, setSeed] = useState(false);
  const results = useQuery({
    queryKey: ['show-results', room.roundId],
    queryFn: () => api<{ standings: { rank: number; userId: string; name: string; score: number; input?: string }[]; seed: string; roomScore: number }>(`/game-shows/${enc(room.gameId)}/results/${enc(room.roundId!)}`),
    enabled: !!room.roundId,
  });
  const rows = results.data?.standings ?? [];
  const winner = rows[0];
  const bots = new Set(room.players.filter(p => p.ai || p.bot).map(p => p.userId));
  return (
    <>
      <Earned before={before} />
      {winner ? (
        <View style={rs.hero}>
          <Text style={rs.kicker}>{tr('GAME OVER')}</Text>
          <Text style={rs.winner}>{winner.userId === user?.userId ? tr('You won!') : `${plainName(winner.name)} ${tr('wins')}`}</Text>
          <Text style={rs.sub}>{`${winner.score} ${tr('points')}${results.data?.roomScore ? ` · ${tr('room score')} ${results.data.roomScore}` : ''}`}</Text>
        </View>
      ) : null}
      {room.prizesPaid && Object.keys(room.prizesPaid).length ? <Card title={tr('Prizes')} detail={Object.entries(room.prizesPaid).filter(([, v]) => v > 0).map(([id, v]) => `${namer(room.players)(id)}: ${v} points`).join('\n')} /> : null}
      <Problem error={results.error} />
      <View style={rs.board}>
        {rows.map((r, i) => {
          const me = r.userId === user?.userId;
          return (
            <View key={r.userId} style={[rs.row, me && rs.rowMe, i < rows.length - 1 && rs.rowLine]}>
              <View style={[rs.rank, i === 0 && rs.rankFirst]}><Text style={[rs.rankText, i === 0 && { color: colors.void }]}>{r.rank}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={rs.name}>{`${plainName(r.name)}${me ? ` (${tr('you')})` : ''}`}</Text>
                <Text style={rs.sub}>{[bots.has(r.userId) ? tr('Bot') : '', r.input === 'touch' ? tr('on a phone') : r.input === 'vr' ? tr('in a headset') : ''].filter(Boolean).join(' · ')}</Text>
              </View>
              <Text style={rs.points}>{r.score}</Text>
            </View>
          );
        })}
      </View>
      {results.data ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={rs.link} onPress={() => setSeed(v => !v)}>{seed ? tr('Hide the fairness check') : tr('Fairness check')}</Text>
          {seed ? <Muted>{`${tr('Every shuffle in this game came from this seed, so anyone can replay it and confirm nothing was rigged:')} ${results.data.seed}`}</Muted> : null}
        </View>
      ) : null}
    </>
  );
}

const rs = StyleSheet.create({
  hero: { backgroundColor: colors.surface, borderRadius: 16, padding: spacing.l, gap: spacing.xs, alignItems: 'center', borderWidth: 1, borderColor: colors.brand },
  kicker: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 1.5 },
  winner: { color: colors.text, fontSize: 28, fontWeight: '800', textAlign: 'center' },
  sub: { color: colors.textMuted, fontSize: sizes.s },
  board: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, padding: spacing.m },
  rowMe: { backgroundColor: colors.surfaceHi },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rank: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  rankFirst: { backgroundColor: colors.brand },
  rankText: { color: colors.text, fontWeight: '800' },
  name: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  points: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  link: { color: colors.brand, fontSize: sizes.s, fontWeight: '700' },
});

/** Between games the show sells its sponsor's things and seats you for the next one. */
function Show({ nightId }: { nightId: string }) {
  const { user } = useSession();
  const night = useQuery({ queryKey: ['night', nightId], queryFn: () => api<Night>(`/game-shows/nights/${enc(nightId)}`), refetchInterval: 10_000 });
  const act = useAct('night');
  const n = night.data;
  if (!n) return <Problem error={night.error} />;
  const next = () => act.mutate(async () => {
    const room = await api<Room>(`/game-shows/nights/${enc(nightId)}/join`, { body: {} });
    router.replace(`/shows/room/${enc(room.roomId)}?night=${enc(nightId)}` as never);
  });
  return (
    <Card title={n.title} detail={n.state === 'break' ? `Break · ${n.secondsLeft}s` : n.state === 'finished' ? 'The show is over' : `Game ${(n.segment ?? 0) + 1} of ${n.segments.length}`}>
      {n.offers?.map(o => (
        <Button key={o.productId} secondary label={`${o.title}${o.priceMinorUnits != null ? ` · ${money(o.priceMinorUnits, o.currency ?? 'USD')}` : ''}`}
          onPress={() => go(`/shop/${enc(o.productId)}`)} />
      ))}
      {n.state === 'break' || n.state === 'playing' ? <Button label={tr('GO TO THE CURRENT GAME')} busy={act.isPending} onPress={next} /> : null}
      {n.host.userId === user?.userId ? <Button secondary label={tr('MOVE THE SHOW ON')} disabled={act.isPending} onPress={() => act.mutate(() => api(`/game-shows/nights/${enc(nightId)}/next`, { body: {} }))} /> : null}
      <Problem error={act.error} />
    </Card>
  );
}

/** Sends someone a notification with this room's code. */
function Invite({ roomId, code }: { roomId: string; code: string }) {
  const [sent, setSent] = useState<string[]>([]);
  const send = useMutation({
    mutationFn: (userId: string) => api<{ invited: string[] }>(`/game-shows/rooms/${enc(roomId)}/invite`, { body: { userIds: [userId] } }),
    onSuccess: r => setSent(now => [...now, ...r.invited]),
  });
  return (
    <>
      <PeoplePicker label={tr('Invite someone')} picked={sent} onPick={p => send.mutate(p.userId)} />
      {sent.length ? <Muted>{tr('Invite sent.')}</Muted> : null}
      <Problem error={send.error} />
      {/* Someone with no account yet: the server texts or emails them a link into this room. */}
      <Button secondary label={tr('INVITE BY EMAIL OR PHONE')} onPress={() => go(`/invite?kind=game&target=${enc(code)}`)} />
    </>
  );
}

/** Talk to the others. Phones and headsets meet in the same call, named after the game room. */
function Voice({ roomId }: { roomId: string }) {
  const [call, setCall] = useState<Call | null>(null);
  const join = useMutation({
    mutationFn: () => api<Call>(`/rooms/${enc(`game_${roomId}`)}/livekit-token`, { method: 'POST' }),
    onSuccess: setCall,
  });
  return (
    <>
      <Button secondary label={tr('JOIN VOICE')} busy={join.isPending} onPress={() => join.mutate()} />
      <Problem error={join.error} />
      <LiveCall call={call} onClose={() => setCall(null)} />
    </>
  );
}

/**
 * A room from lobby to results: the stage, your move, then people, chat, scores
 * and voice. `embedded` sits inside another page, such as under a match.
 */
/** Whose turn it is, in one line that cannot be missed. */
function Banner({ tone, text }: { tone: 'you' | 'idle'; text: string }) {
  return (
    <View style={[bannerStyles.box, tone === 'you' ? bannerStyles.you : bannerStyles.idle]} accessibilityRole="alert">
      <Text style={[bannerStyles.text, tone === 'you' && bannerStyles.textYou]}>{text}</Text>
    </View>
  );
}

/** Everyone's score in one row, leader first; whoever has to act now is marked. */
function ScoreStrip({ room, me }: { room: Room; me: string }) {
  const sorted = [...room.players].sort((a, b) => b.score - a.score);
  const acting = new Set(room.actors ?? []);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {sorted.map((pl, i) => (
        <View key={pl.userId} style={[bannerStyles.chip, pl.userId === me && bannerStyles.chipMe, acting.has(pl.userId) && bannerStyles.chipActing]}>
          <Text style={bannerStyles.chipName} numberOfLines={1}>{i === 0 && pl.score > 0 ? '♛ ' : ''}{pl.userId === me ? tr('You') : plainName(pl.name)}</Text>
          <Text style={bannerStyles.chipScore}>{pl.score}</Text>
          {acting.has(pl.userId) ? <Text style={bannerStyles.chipTurn}>{tr('to play')}</Text> : null}
        </View>
      ))}
    </ScrollView>
  );
}

const bannerStyles = StyleSheet.create({
  box: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1 },
  you: { backgroundColor: colors.brand, borderColor: colors.brand },
  idle: { backgroundColor: colors.surface, borderColor: colors.border },
  text: { color: colors.textMuted, fontSize: sizes.m, fontWeight: '700', textAlign: 'center' },
  textYou: { color: colors.textInverse, fontWeight: '900' },
  chip: { minWidth: 84, alignItems: 'center', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipMe: { borderColor: colors.brand },
  chipActing: { backgroundColor: `${colors.brand}22` },
  chipName: { color: colors.textMuted, fontSize: sizes.xs, maxWidth: 96 },
  chipScore: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  chipTurn: { color: colors.brand, fontSize: 10, fontWeight: '800' },
});

/** The server (and the AI players behind it) may be slow: wait up to `seconds`, then say so instead of hanging. */
async function callWithin<T>(path: string, body: object, seconds = 12): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), seconds * 1000);
  try {
    return await api<T>(path, { body, signal: controller.signal });
  } catch (e) {
    if (controller.signal.aborted) throw new Error(`The server did not answer in ${seconds} seconds. Nothing was lost: try again.`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export function RoomPlay({ code, nightId, embedded }: { code: string; nightId?: string; embedded?: boolean }) {
  const { user } = useSession();
  const me = user?.userId ?? '';
  const client = useQueryClient();
  const key = ['show-room', code];
  const [roomId, setRoomId] = useState<string>();
  const live = useChannel(roomId ? `show:${roomId}` : undefined, () => { client.invalidateQueries({ queryKey: key }); });
  const state = useQuery({
    queryKey: key,
    queryFn: () => api<Room>(`/game-shows/rooms/${enc(code)}/state`),
    // Reading the room is also what moves it on, so keep reading even with the socket up.
    refetchInterval: q => (q.state.data?.status === 'finished' ? false : live ? 5_000 : 2_500),
  });
  const room = state.data;
  useEffect(() => { if (room) setRoomId(room.roomId); }, [room?.roomId]);
  useLeaveIfDisabled(state.error);

  // The clock counts down here and the room is read again when it reaches zero.
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick(n => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = room?.secondsLeft === undefined ? undefined : Math.max(0, Math.round(room.secondsLeft - (Date.now() - state.dataUpdatedAt) / 1000));
  useEffect(() => { if (left === 0) state.refetch(); }, [left === 0]);

  // Kept from the turn before, so a revealed answer can be shown in words.
  const asked = useRef<{ step: number; now?: string[]; before?: string[] }>({ step: -1 });
  const step = (room?.lastReveal?.step ?? -1) + 1;
  if (room && asked.current.step !== step) asked.current = { step, before: asked.current.now };
  if (room?.public?.options) asked.current.now = room.public.options;

  // Badges owned when the room opened, to tell which ones this match won.
  const [badgesBefore, setBadgesBefore] = useState<Set<string>>();
  const owned = useQuery({ queryKey: ['badges-start', code], queryFn: () => api<{ items: Badge[] }>('/me/collectables'), enabled: !!me, staleTime: Infinity, retry: false });
  useEffect(() => { if (owned.data && !badgesBefore) setBadgesBefore(new Set(owned.data.items.filter(b => b.owned).map(idOf))); }, [owned.data]);
  useRememberGame(room, me, room?.title);
  const act = useAct();
  const [say, setSay] = useState('');
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [muted, setMuted] = useState<Set<string>>(new Set());
  const [held, setHeld] = useState(false);
  const [watching, setWatching] = useState(false);
  const voiceOn = useGate()('watch_rooms');
  const catalog = useQuery({ queryKey: ['show-catalog'], queryFn: () => api<Catalog>('/game-shows/catalog'), select: flatCatalog });
  useLandscapeFor(!embedded && room?.gameId === 'private_texas_holdem');
  const post = (body: object) => act.mutate(async () => {
    client.setQueryData(key, await callWithin<Room>(`/game-shows/rooms/${enc(code)}/action`, body));
  });

  if (!room) return state.error ? <Problem error={state.error} /> : <Loading />;
  const host = room.hostId === me;
  // `you` covers a crowd too big to be listed in full.
  const inRoom = !!room.you || room.players.some(p => p.userId === me);
  const name = namer(room.players);
  const bingo = room.gameId.endsWith('_bingo');
  const predicting = room.phase === 'predict';
  // A server that sends host controls sends them to the host only; an older one is judged by who opened the room.
  const hostControls = room.hostControls ?? (host && !('guide' in room) ? { canEndPhase: true, canCall: true } : undefined);
  const callable: string[] = room.hostControls?.callOptions?.length ? room.hostControls.callOptions
    : predicting ? room.public?.options ?? [] : bingo ? (room.you?.private.card ?? []).filter((c: string) => !room.public?.called.includes(c)) : [];

  const game = catalog.data?.items.find(g => g.gameId === room.gameId);
  const chat = (text: string, sent?: () => void) => act.mutate(async () => {
    const out = await callWithin<Room & { held?: boolean }>(`/game-shows/rooms/${enc(code)}/action`, { type: 'chat', data: { text } });
    setHeld(!!out.held);
    if (!out.held) client.setQueryData(key, out);
    sent?.();
  });

  const stage = (
    <>
      {nightId ? <Show nightId={nightId} /> : null}
      {room.customGameId && room.title ? <Body>{room.title}</Body>
        : game ? <Body>{game.title}{game.touchEdition ? ' · Touch Edition' : ''}</Body> : null}
      <Muted>{tr('Room')} {room.code} · {room.playerCount} {tr('playing')}{room.spectatorCount ? ` · ${room.spectatorCount} watching` : ''}</Muted>
      {room.gameId === 'private_texas_holdem' ? <Muted>{CHIPS_NOTICE}</Muted> : null}
      <CreditsFor target={room.gameId} />
      <Problem error={act.error ?? state.error} />
      {room.entryPoints ? <Muted>{`Paid table: ${room.entryPoints} points to sit.${room.prizes?.length ? ` Prizes: ${room.prizes.map(p => `${p.rank}. ${p.points}`).join(', ')} points.` : ''} Play points have no cash value.`}</Muted> : null}
      {room.aiHost ? <Card title={`${room.aiHost.name}${room.aiHost.title ? ` · ${room.aiHost.title}` : ''}`} detail={room.aiHost.line} /> : null}
      {room.status === 'lobby' ? <Body>{tr('Share the code')} {room.code} {tr('to invite people.')}</Body> : null}
      {room.status === 'lobby' ? <GuideCard guide={room.guide ?? game?.guide} /> : room.status === 'playing' ? <HowToPlay guide={room.guide ?? game?.guide} gameId={room.gameId} first /> : null}
      {room.status === 'playing' ? (
        <>
          <Heading>{label(room.phase ?? '')} {tr('· round')} {room.round} {tr('of')} {room.rounds} · {left}s</Heading>
          <ScoreStrip room={room} me={me} />
          <Reveal room={room} options={asked.current.before} />
          <QuestionStyle room={room} />
          <Table room={room} />
        </>
      ) : null}
      {room.status === 'finished' ? (
        <>
          <Results room={room} before={badgesBefore} />
          <Reveal room={room} options={asked.current.before ?? asked.current.now} title={tr('How the last round went')} />
          {!nightId && !embedded ? <Button label={tr('PLAY AGAIN')} onPress={() => router.replace((room.customGameId ? '/shows/community' : `/shows/${enc(room.gameId)}`) as never)} /> : null}
        </>
      ) : null}
    </>
  );

  const controls = (
    <>
      {room.status === 'lobby' ? (
        host ? <Button label={tr('START')} busy={act.isPending} onPress={() => post({ type: 'start' })} />
          : <Muted>{nightId ? 'The game starts by itself.' : 'Waiting for the host to start.'}</Muted>
      ) : null}
      {room.status === 'playing' ? (
        <>
          {!room.you ? <Banner tone="idle" text={tr('You are watching this one.')} />
            : room.you.moved ? <Banner tone="idle" text={tr('Move sent. Waiting for the others.')} />
              : !room.you.yourTurn || (room.alive && !room.alive.includes(me)) ? (
                <Banner tone="idle" text={room.alive && !room.alive.includes(me) ? 'You are out. Stay and watch.' : `Waiting for ${room.actors?.map(name).join(', ')}.`} />
              ) : <Banner tone="you" text={tr('Your turn')} />}
          {room.you?.help ? <Muted>{room.you.help}</Muted> : null}
          {room.you && !room.you.moved && room.you.yourTurn && !(room.alive && !room.alive.includes(me)) ? <Moves key={`${room.roundId}:${step}`} room={room} me={me} busy={act.isPending} send={data => post({ type: 'move', data })} /> : null}
          {room.you?.private.role && room.gameId === 'secret_circle' ? (
            <Card title={`You are: ${room.you.private.role}`}
              detail={room.you.private.partners?.length ? `With ${room.you.private.partners.map(name).join(', ')}`
                : Object.entries<string>(room.you.private.seen ?? {}).map(([id, r]) => `${name(id)}: ${r === 'infiltrator' ? 'infiltrator' : 'not an infiltrator'}`).join('\n')} />
          ) : null}
          {room.gameId === 'invisible_hand' && room.you ? (
            <Muted>{tr('Your goods:')} {Object.entries(room.you.private.hand ?? {}).map(([g, n]) => `${n} ${g}`).join(', ')} {tr('· favourite:')} {room.you.private.favourite} {tr('· prices:')} {Object.entries(room.public?.prices ?? {}).map(([g, v]) => `${g} ${v}`).join(', ')}</Muted>
          ) : null}
          {hostControls ? (
            <>
              <Heading>{tr('Host')}</Heading>
              {hostControls.callHelp ? <Muted>{hostControls.callHelp}</Muted> : null}
              {hostControls.canCall && callable.length ? (
                <Wrap>{callable.map(v => <Chip key={v} label={label(v)} disabled={act.isPending} onPress={() => post({ type: 'call', data: { value: v } })} />)}</Wrap>
              ) : null}
              {hostControls.canEndPhase !== false ? <Button secondary label={tr('END THIS PHASE NOW')} disabled={act.isPending} onPress={() => post({ type: 'advance' })} /> : null}
            </>
          ) : null}
        </>
      ) : null}
      {room.status !== 'finished' && !inRoom ? (
        watching ? <Muted>{tr('You are watching.')}</Muted> : (
          <Button secondary label={tr('JOIN THIS ROOM')} busy={act.isPending}
            onPress={() => act.mutate(async () => {
              const next = await api<Room>(`/game-shows/rooms/${enc(code)}/join`, { body: {} });
              client.setQueryData(key, next);
              setWatching(!next.players.some(p => p.userId === me));
            })} />
        )
      ) : null}
    </>
  );

  const scores = [...room.players].sort((x, y) => y.score - x.score);
  const social = (
    <Tabs tabs={[
      {
        id: 'people', title: 'People', content: (
          <>
            {room.players.map(p => <Card key={p.userId} avatar={<PlayerPhoto url={undefined} name={plainName(p.name)} size={36} />} title={`${plainName(p.name)}${p.userId === me ? ` (${tr('you')})` : ''}`} detail={[p.ai || p.bot ? tr('Bot') : '', room.teams?.[p.userId] ? `${tr('team')} ${room.teams[p.userId]}` : ''].filter(Boolean).join(' · ') || undefined} />)}
            {inRoom && room.status !== 'finished' ? <Invite roomId={room.roomId} code={room.code} /> : null}
            {inRoom && room.status !== 'finished' ? <Handoff what={() => ({ roomId: room.roomId })} note="You keep your seat and score, and this phone stays your private screen." /> : null}
            {inRoom && room.status !== 'finished' ? (
              <Button secondary label={tr('LEAVE ROOM')} disabled={act.isPending}
                onPress={() => act.mutate(async () => {
                  await api(`/game-shows/rooms/${enc(code)}/action`, { body: { type: 'leave' } });
                  client.removeQueries({ queryKey: key });
                  if (!embedded) leave();
                })} />
            ) : null}
          </>
        ),
      },
      {
        id: 'chat', title: 'Chat', content: (
          <>
            {room.chat.map((m, i) => <Muted key={`${m.at}-${i}`}>{plainName(m.name)}: {m.text}</Muted>)}
            {held ? <Muted>{tr('Your message is waiting for a moderator.')}</Muted> : null}
            {!inRoom ? <Muted>{tr('Join the room to chat.')}</Muted> : room.public?.chat === false ? <Muted>{tr('Quiet until morning.')}</Muted> : (
              <>
                <Field value={say} onChangeText={setSay} maxLength={300} placeholder={tr('Say something')} />
                <Button secondary label={tr('SEND MESSAGE')} disabled={!say.trim() || act.isPending} onPress={() => chat(say.trim(), () => setSay(''))} />
              </>
            )}
          </>
        ),
      },
      {
        id: 'scores', title: 'Scores', content: (
          <>
            {scores.map((p, i) => <Muted key={p.userId}>{i + 1}. {plainName(p.name)}{p.userId === me ? ' (you)' : ''} · {p.score}</Muted>)}
            <Button secondary label={tr('SEASON LEADERBOARD')} onPress={() => go(`/shows/leaderboard${game?.crossPlay === 'ranked_by_input' ? `?gameId=${enc(room.gameId)}` : ''}`)} />
          </>
        ),
      },
      voiceOn && inRoom && { id: 'voice', title: 'Voice', content: <Voice roomId={room.roomId} /> },
    ]} />
  );

  // Safety: mute hides a person's table chat here; block and report go to the server.
  const clean = (r: typeof room) => (muted.size ? { ...r!, chat: r!.chat.filter(c => !muted.has(c.userId)) } : r!);
  const safety = inRoom && room.status !== 'lobby' && ['majority_trap', 'invisible_hand', 'secret_circle'].includes(room.gameId) ? (
    safetyOpen
      ? <SafetySheet room={room} me={me} muted={muted} onMute={id => setMuted(m => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; })} onClose={() => setSafetyOpen(false)} />
      : <Button secondary label={tr('SAFETY: REPORT, BLOCK, MUTE')} onPress={() => setSafetyOpen(true)} />
  ) : null;

  // Cards are played like the casino: the table above, your choices in a sheet.
  if (!embedded && room.gameId === 'private_texas_holdem') {
    return <GameBoard controlsTitle="Your action" surface={<>{stage}{social}</>} controls={controls} />;
  }
  // The new Invisible Hand has its own screens (rules version 2.0, or the new phase names).
  const v2 = room.gameId === 'invisible_hand' && (game?.rulesVersion === '2.0' || ['brief', 'pitch', 'offers', 'respond', 'shock', 'accuse', 'final'].includes(room.phase ?? '') || room.public?.ruleset === 'v2');
  if (v2) {
    const hand = (
      <>
        <Problem error={act.error ?? state.error} />
        <InvisibleHand room={clean(room)} me={me} busy={act.isPending} left={left} host={host} guide={room.guide ?? game?.guide}
          send={data => post({ type: 'move', data })} start={() => post({ type: 'start' })} startBusy={act.isPending}
          invite={inRoom ? <Invite roomId={room.roomId} code={room.code} /> : undefined}
          voice={inRoom && (room.talk?.voice?.open ?? voiceOn) ? <Voice roomId={room.roomId} /> : undefined}
          onAgain={room.status === 'finished' && !nightId && !embedded ? () => router.replace('/shows/invisible_hand' as never) : undefined} />
        {safety}
        {inRoom && room.status !== 'finished' ? (
          <Button secondary label={tr('LEAVE ROOM')} disabled={act.isPending}
            onPress={() => act.mutate(async () => {
              await api(`/game-shows/rooms/${enc(code)}/action`, { body: { type: 'leave' } });
              client.removeQueries({ queryKey: key });
              if (!embedded) leave();
            })} />
        ) : null}
      </>
    );
    return embedded ? hand : <LockableScroll contentStyle={gamePage}>{hand}</LockableScroll>;
  }
  if (room.gameId === 'majority_trap') {
    const trap = (
      <>
        <Problem error={act.error ?? state.error} />
        <MajorityTrap room={clean(room)} me={me} busy={act.isPending} left={left} host={host} guide={room.guide ?? game?.guide}
          send={data => (data && typeof data === 'object' && 'chat' in data) ? chat((data as { chat: string }).chat) : post({ type: 'move', data })} start={() => post({ type: 'start' })} startBusy={act.isPending}
          invite={inRoom ? <Invite roomId={room.roomId} code={room.code} /> : undefined}
          voice={inRoom && (room.talk?.voice?.open ?? voiceOn) ? <Voice roomId={room.roomId} /> : undefined}
          onAgain={room.status === 'finished' && !nightId && !embedded ? () => router.replace('/shows/majority_trap' as never) : undefined} />
        {safety}
        {inRoom && room.status !== 'finished' ? (
          <Button secondary label={tr('LEAVE ROOM')} disabled={act.isPending}
            onPress={() => act.mutate(async () => {
              await api(`/game-shows/rooms/${enc(code)}/action`, { body: { type: 'leave' } });
              client.removeQueries({ queryKey: key });
              if (!embedded) leave();
            })} />
        ) : null}
      </>
    );
    return embedded ? trap : <LockableScroll contentStyle={gamePage}>{trap}</LockableScroll>;
  }
  if (room.gameId === 'secret_circle') {
    // Its own screens, and only the game: no credits, scores or tabs around it.
    const game_ = (
      <>
        <Problem error={act.error ?? state.error} />
        <SecretCircle room={clean(room)} me={me} busy={act.isPending} left={left} host={host} guide={room.guide ?? game?.guide}
          send={data => post({ type: 'move', data })} start={() => post({ type: 'start' })} startBusy={act.isPending} chat={chat}
          teamChat={(text, sent) => act.mutate(async () => { client.setQueryData(key, await callWithin<Room>(`/game-shows/rooms/${enc(code)}/action`, { type: 'chat', data: { text, channel: 'team' } })); sent?.(); })}
          invite={inRoom ? <Invite roomId={room.roomId} code={room.code} /> : undefined}
          voice={inRoom ? (room.talk?.voice?.open ?? voiceOn) ? <Voice roomId={room.roomId} /> : <><Button secondary label={tr('JOIN VOICE')} disabled onPress={() => undefined} /><Muted>{room.talk?.voice?.reason ?? ''}</Muted></> : undefined} />
        {!inRoom && room.status !== 'finished' ? <Button secondary label={tr('JOIN THIS ROOM')} busy={act.isPending} onPress={() => act.mutate(async () => { client.setQueryData(key, await api<Room>(`/game-shows/rooms/${enc(code)}/join`, { body: {} })); })} /> : null}
        {safety}
        {inRoom && room.status !== 'finished' ? (
          <Button secondary label={tr('LEAVE ROOM')} disabled={act.isPending}
            onPress={() => act.mutate(async () => {
              await api(`/game-shows/rooms/${enc(code)}/action`, { body: { type: 'leave' } });
              client.removeQueries({ queryKey: key });
              if (!embedded) leave();
            })} />
        ) : null}
        {room.status === 'finished' && !nightId && !embedded ? <Button secondary label={tr('PLAY AGAIN')} onPress={() => router.replace('/shows/secret_circle' as never)} /> : null}
      </>
    );
    return embedded ? game_ : <LockableScroll contentStyle={gamePage}>{game_}</LockableScroll>;
  }
  const page = <>{stage}{controls}{social}</>;
  return embedded ? page : <LockableScroll contentStyle={roomPage}>{page}</LockableScroll>;
}

/** The three full-screen games are one 430 wide card: the buttons under it sit in the same column. */
const gamePage = { paddingHorizontal: spacing.l, paddingBottom: spacing.xxxl, gap: spacing.m, width: '100%' as const, maxWidth: 430 + spacing.l * 2, alignSelf: 'center' as const };
export const ROOM_WIDTH = 760;
const roomPage = { paddingHorizontal: spacing.l, paddingBottom: spacing.xxxl, gap: spacing.m, width: '100%' as const, maxWidth: ROOM_WIDTH, alignSelf: 'center' as const };

function useLandscapeFor(on: boolean) {
  useEffect(() => (on ? allowLandscape() : undefined), [on]);
}
