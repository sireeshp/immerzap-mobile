/** A game-show room from lobby to results. The server runs the game; this draws it. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/api/http';
import { useChannel } from '@/api/realtime';
import { Body, Button, Card, Chip, Field, go, Heading, Loading, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct } from '@/social/api';
import { label, namer, type Night, type Room } from '@/shows/api';
import { POSITIONS } from '@/shows/Board';
import { Moves, Table } from '@/shows/Moves';

/** What the last phase came to, in words. */
function Reveal({ room, options }: { room: Room; options?: string[] }) {
  const last = room.lastReveal;
  if (!last) return null;
  const name = namer(room.players);
  const show = (key: string, value: any): string => {
    if ((key === 'answer' || key === 'winner') && typeof value === 'number' && options?.[value]) return options[value];
    // Positions come as numbers for a headset; say where they are on the flat board.
    if (key === 'answer' && room.gameId === 'picture_storm_360') return POSITIONS[value];
    if (key === 'shadowAt') return `column ${value[0] + 1}, row ${value[1] + 1}`;
    if (Array.isArray(value)) return value.map(v => show('', v)).join(', ');
    if (value && typeof value === 'object') return Object.entries(value).map(([k, v]) => `${name(k)} ${show('', v)}`).join(', ');
    if (typeof value === 'boolean') return value ? 'yes' : 'no';
    return name(String(value));
  };
  const lines = Object.entries(last.reveal).filter(([k, v]) => !['map', 'cue', 'clues', 'target'].includes(k) && v !== '' && v !== null && !(typeof v === 'object' && !Object.keys(v).length));
  if (!lines.length && !last.out.length) return null;
  return (
    <Card title="Last turn">
      {lines.map(([k, v]) => <Muted key={k}>{label(k.replace(/([A-Z])/g, ' $1').toLowerCase())}: {show(k, v)}</Muted>)}
      {last.out.length ? <Muted>Out: {last.out.map(name).join(', ')}</Muted> : null}
    </Card>
  );
}

function Results({ room }: { room: Room }) {
  const results = useQuery({
    queryKey: ['show-results', room.roundId],
    queryFn: () => api<{ standings: { rank: number; userId: string; name: string; score: number }[]; seed: string; roomScore: number }>(`/game-shows/${enc(room.gameId)}/results/${enc(room.roundId!)}`),
    enabled: !!room.roundId,
  });
  return (
    <>
      <Heading>Results</Heading>
      <Problem error={results.error} />
      {results.data?.roomScore ? <Body>Room score: {results.data.roomScore}</Body> : null}
      {results.data?.standings.map(s => <Card key={s.userId} title={`${s.rank}. ${s.name}`} detail={`${s.score} points`} />)}
      {results.data ? <Muted>Fairness seed: {results.data.seed}</Muted> : null}
    </>
  );
}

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
      {n.state === 'break' || n.state === 'playing' ? <Button label="GO TO THE CURRENT GAME" busy={act.isPending} onPress={next} /> : null}
      {n.host.userId === user?.userId ? <Button secondary label="MOVE THE SHOW ON" disabled={act.isPending} onPress={() => act.mutate(() => api(`/game-shows/nights/${enc(nightId)}/next`, { body: {} }))} /> : null}
      <Problem error={act.error} />
    </Card>
  );
}

function Play({ code, nightId }: { code: string; nightId?: string }) {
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

  const act = useAct();
  const [say, setSay] = useState('');
  const [held, setHeld] = useState(false);
  const [call, setCall] = useState('');
  const [watching, setWatching] = useState(false);
  const post = (body: object) => act.mutate(async () => {
    client.setQueryData(key, await api<Room>(`/game-shows/rooms/${enc(code)}/action`, { body }));
  });

  if (!room) return state.error ? <Problem error={state.error} /> : <Loading />;
  const host = room.hostId === me;
  // `you` covers a crowd too big to be listed in full.
  const inRoom = !!room.you || room.players.some(p => p.userId === me);
  const name = namer(room.players);
  const bingo = room.gameId.endsWith('_bingo');
  const predicting = room.phase === 'predict';
  const callable: string[] = predicting ? room.public?.options ?? [] : bingo ? (room.you?.private.card ?? []).filter((c: string) => !room.public?.called.includes(c)) : [];

  return (
    <>
      {nightId ? <Show nightId={nightId} /> : null}
      <Muted>Room {room.code} · {room.playerCount} playing{room.spectatorCount ? ` · ${room.spectatorCount} watching` : ''}</Muted>
      <Problem error={act.error ?? state.error} />

      {room.status === 'lobby' ? (
        <>
          <Body>Share the code {room.code} to invite people.</Body>
          {host ? <Button label="START" busy={act.isPending} onPress={() => post({ type: 'start' })} />
            : <Muted>{nightId ? 'The game starts by itself.' : 'Waiting for the host to start.'}</Muted>}
        </>
      ) : null}

      {room.status === 'playing' ? (
        <>
          <Heading>{label(room.phase ?? '')} · round {room.round} of {room.rounds} · {left}s</Heading>
          <Reveal room={room} options={asked.current.before} />
          <Table room={room} />
          {!room.you ? <Muted>You are not playing this one.</Muted>
            : room.you.moved ? <Muted>Move sent. Waiting for the others.</Muted>
              : !room.you.yourTurn || (room.alive && !room.alive.includes(me)) ? (
                <Muted>{room.alive && !room.alive.includes(me) ? 'You are out. Stay and watch.' : `Waiting for ${room.actors?.map(name).join(', ')}.`}</Muted>
              ) : <Moves key={`${room.roundId}:${step}`} room={room} me={me} busy={act.isPending} send={data => post({ type: 'move', data })} />}
          {room.you?.private.role && room.gameId === 'secret_circle' ? (
            <Card title={`You are: ${room.you.private.role}`}
              detail={room.you.private.partners?.length ? `With ${room.you.private.partners.map(name).join(', ')}`
                : Object.entries<string>(room.you.private.seen ?? {}).map(([id, r]) => `${name(id)}: ${r === 'infiltrator' ? 'infiltrator' : 'not an infiltrator'}`).join('\n')} />
          ) : null}
          {room.gameId === 'invisible_hand' && room.you ? (
            <Muted>Your goods: {Object.entries(room.you.private.hand ?? {}).map(([g, n]) => `${n} ${g}`).join(', ')} · favourite: {room.you.private.favourite} · prices: {Object.entries(room.public?.prices ?? {}).map(([g, v]) => `${g} ${v}`).join(', ')}</Muted>
          ) : null}
          {host ? (
            <>
              <Heading>Host</Heading>
              {callable.length ? (
                <>
                  <Muted>Tap what really happened.</Muted>
                  <Wrap>{callable.map(v => <Chip key={v} label={label(v)} disabled={act.isPending} onPress={() => post({ type: 'call', data: { value: v } })} />)}</Wrap>
                </>
              ) : null}
              {bingo ? (
                <>
                  <Field label="Call another phrase (exact words)" value={call} onChangeText={setCall} />
                  <Button secondary label="CALL IT" disabled={!call.trim() || act.isPending} onPress={() => { post({ type: 'call', data: { value: call.trim() } }); setCall(''); }} />
                </>
              ) : null}
              <Button secondary label="END THIS PHASE NOW" disabled={act.isPending} onPress={() => post({ type: 'advance' })} />
            </>
          ) : null}
        </>
      ) : null}

      {room.status === 'finished' ? (
        <>
          <Reveal room={room} options={asked.current.before ?? asked.current.now} />
          <Results room={room} />
          {!nightId ? <Button secondary label="PLAY AGAIN" onPress={() => router.replace(`/shows/${enc(room.gameId)}` as never)} /> : null}
        </>
      ) : (
        <>
          <Heading>Players</Heading>
          {room.players.map(p => <Muted key={p.userId}>{p.name}{p.userId === me ? ' (you)' : ''}{p.bot ? ' · computer' : ''} · {p.score}{room.teams?.[p.userId] ? ` · team ${room.teams[p.userId]}` : ''}</Muted>)}
          <Heading>Chat</Heading>
          {room.chat.map((m, i) => <Muted key={`${m.at}-${i}`}>{m.name}: {m.text}</Muted>)}
          {held ? <Muted>Your message is waiting for a moderator.</Muted> : null}
          {inRoom ? (
            room.public?.chat === false ? <Muted>Quiet until morning.</Muted> : (
              <>
                <Field value={say} onChangeText={setSay} maxLength={300} placeholder="Say something" />
                <Button secondary label="SEND MESSAGE" disabled={!say.trim() || act.isPending}
                  onPress={() => act.mutate(async () => {
                    const out = await api<Room & { held?: boolean }>(`/game-shows/rooms/${enc(code)}/action`, { body: { type: 'chat', data: { text: say.trim() } } });
                    setHeld(!!out.held);
                    if (!out.held) client.setQueryData(key, out);
                    setSay('');
                  })} />
                <Button secondary label="LEAVE ROOM" disabled={act.isPending}
                  onPress={() => act.mutate(async () => {
                    await api(`/game-shows/rooms/${enc(code)}/action`, { body: { type: 'leave' } });
                    client.removeQueries({ queryKey: key });
                    router.back();
                  })} />
              </>
            )
          ) : watching ? <Muted>You are watching.</Muted> : (
            <Button secondary label="JOIN THIS ROOM" busy={act.isPending}
              onPress={() => act.mutate(async () => {
                const next = await api<Room>(`/game-shows/rooms/${enc(code)}/join`, { body: {} });
                client.setQueryData(key, next);
                setWatching(!next.players.some(p => p.userId === me));
              })} />
          )}
        </>
      )}
    </>
  );
}

export default function ShowRoomScreen() {
  const { code, night } = useLocalSearchParams<{ code: string; night?: string }>();
  return (
    <Screen title="Game room">
      <SignedIn why="Sign in to play.">
        <Play key={code} code={code} nightId={night} />
      </SignedIn>
    </Screen>
  );
}
