/**
 * The controls for the phase now. The server holds the rules; this only collects
 * a move. Remount it (by key) for each new step so choices start empty.
 */
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Body, Button, Chip, Field, Muted, Wrap } from '@/components/ui';
import { colors, radius } from '@/theme/tokens';
import { card, label, namer, type Room } from './api';
import { ChaseBoard, Picture } from './Board';
import { aimAt, waveDetector } from './gesture';
import { DragAim, LookAround, SwipePad, Tiles, type Look } from './Touch';
import { tr } from '@/i18n/tr';

type Send = (move: Record<string, unknown>) => void;
interface Props { room: Room; me: string; send: Send; busy: boolean }


function Pick<T extends string | number>({ items, value, onPick, name = String }: {
  items: readonly T[]; value?: T; onPick: (v: T) => void; name?: (v: T) => string;
}) {
  return <Wrap>{items.map(i => <Chip key={i} label={name(i)} on={value === i} onPress={() => onPick(i)} />)}</Wrap>;
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

const clueWords = (clue: string) => clue.charAt(0).toUpperCase() + clue.slice(1);

/** One choice sent the moment it is tapped. */
function Options({ options, send, busy, field = 'option', values }: {
  options: string[]; send: Send; busy: boolean; field?: string; values?: (string | number)[];
}) {
  return (
    <>
      {options.map((o, i) => <Button key={`${o}-${i}`} secondary label={label(o)} disabled={busy} onPress={() => send({ [field]: values ? values[i] : i })} />)}
    </>
  );
}

/** Flick or drag; the tapped target below does the same without a gesture. */
function Skill({ game, sport, send, busy }: { game: string; sport: string; send: Send; busy: boolean }) {
  const [taps, setTaps] = useState(false);
  return (
    <>
      {taps ? <Shoot sport={sport} send={send} busy={busy} />
        : game === 'darts' ? <DragAim busy={busy} onThrow={send} /> : <SwipePad sport={sport} busy={busy} onShot={send} />}
      <Button secondary label={taps ? 'USE GESTURES' : 'USE TAPS INSTEAD'} onPress={() => setTaps(!taps)} />
    </>
  );
}

/**
 * Look where asked and nowhere else. `turned` is all the turning done, which is
 * how the server knows whether the lure worked.
 */
function Turn({ kind, yaw, send, busy }: { kind: string; yaw: number; send: Send; busy: boolean }) {
  const [view, setView] = useState<Look>({ yaw: 0, pitch: 0 });
  const turned = useRef(0);
  const last = useRef(0);
  const look = (next: Look) => {
    turned.current = Math.min(360, turned.current + Math.abs(next.yaw - last.current) % 360);
    last.current = next.yaw;
    setView({ yaw: next.yaw, pitch: 0 });
  };
  return (
    <>
      <Body>{kind === 'look' ? 'Turn to the light' : kind === 'lure' ? 'Something at the edge… stay where you are' : 'Stay where you are'}</Body>
      <LookAround label={tr('Room around you')} view={view} onView={look} light={kind === 'look' ? yaw : undefined} />
      <Button label={kind === 'look' ? 'I AM LOOKING AT IT' : 'I AM STAYING'} busy={busy}
        onPress={() => send({ yaw: view.yaw, turned: Math.round(turned.current) })} />
    </>
  );
}

/** Look around, then touch where the thing is hiding. */
function Hunt({ send, busy }: { send: Send; busy: boolean }) {
  const [view, setView] = useState<Look>({ yaw: 0, pitch: 0 });
  const [at, setAt] = useState<Look>();
  return (
    <>
      <LookAround label={tr('Picture to search')} view={view} onView={setView} onPick={setAt} picked={at} />
      <Button secondary label={tr('MARK THE CENTRE')} onPress={() => setAt(view)} />
      <Button label={tr('SEND')} busy={busy} disabled={!at} onPress={() => send({ ...at })} />
    </>
  );
}

/** Tap the target to aim: x and y run from -100 to 100. */
function Shoot({ sport, send, busy }: { sport: string; send: Send; busy: boolean }) {
  const [aim, setAim] = useState<{ x: number; y: number }>();
  const [power, setPower] = useState(70);
  const [size, setSize] = useState(1);
  return (
    <>
      <Muted>{sport === 'bowling' ? 'Tap left or right of the middle to aim.' : 'Tap the target to aim.'}</Muted>
      <Pressable accessibilityLabel={tr('Target')} style={styles.target} onLayout={e => setSize(e.nativeEvent.layout.width || 1)}
        onPress={e => setAim(aimAt(e.nativeEvent.locationX, e.nativeEvent.locationY, size))}>
        <View pointerEvents="none" style={styles.cross} />
        {aim ? <View pointerEvents="none" style={[styles.dot, { left: `${(aim.x + 100) / 2}%`, top: `${(100 - aim.y) / 2}%` }]} /> : null}
      </Pressable>
      <Muted>{tr('Power')}</Muted>
      <Pick items={[40, 55, 70, 85, 100]} value={power} onPick={setPower} />
      <Button label={tr('SHOOT')} busy={busy} disabled={!aim} onPress={() => send({ ...aim, power })} />
    </>
  );
}

/** Tap on each flash; how far off each tap was is sent after the last beat. */
function Lightstick({ beats, send }: { beats: number[]; send: Send }) {
  const [running, setRunning] = useState(false);
  const [lit, setLit] = useState(false);
  const started = useRef(0);
  const offsets = useRef(new Map<number, number>());
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const start = () => {
    setRunning(true);
    const lead = 1500;
    started.current = Date.now() + lead;
    timers.current = beats.flatMap(b => [setTimeout(() => setLit(true), lead + b), setTimeout(() => setLit(false), lead + b + 150)]);
    timers.current.push(setTimeout(() => send({ offsetsMs: [...offsets.current.values()] }), lead + beats[beats.length - 1] + 600));
  };
  const wave = () => {
    const at = Date.now() - started.current;
    const nearest = beats.reduce((best, b, i) => (Math.abs(at - b) < Math.abs(at - beats[best]) ? i : best), 0);
    const off = Math.round(at - beats[nearest]);
    if (Math.abs(off) <= 1000 && !offsets.current.has(nearest)) offsets.current.set(nearest, off);
  };

  // A sharp wave of the phone counts the same as a tap.
  const waveRef = useRef(wave);
  waveRef.current = wave;
  useEffect(() => {
    if (!running) return;
    let sub: { remove: () => void } | undefined;
    let gone = false;
    const jolted = waveDetector();
    (async () => {
      const { Accelerometer } = require('expo-sensors') as typeof import('expo-sensors');
      if (gone || !(await Accelerometer.isAvailableAsync())) return;
      Accelerometer.setUpdateInterval(50);
      sub = Accelerometer.addListener(g => { if (jolted(g, Date.now())) waveRef.current(); });
    })().catch(() => undefined);
    return () => { gone = true; sub?.remove(); };
  }, [running]);

  if (!running) return <><Muted>{tr('Tap, or wave the phone, on each flash.')}</Muted><Button label={tr('START THE BEAT')} onPress={start} /></>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={tr('Wave')} onPressIn={wave} style={[styles.pad, lit && styles.padLit]}>
      <Body>{tr('WAVE')}</Body>
    </Pressable>
  );
}

export function Moves({ room, me, send, busy }: Props) {
  const p = room.public ?? {};
  const mine = room.you?.private ?? {};
  const name = namer(room.players);
  const others = (room.alive ?? room.players.map(x => x.userId)).filter(id => id !== me);
  const [a, setA] = useState<any>();
  const [b, setB] = useState<any>();
  const [c, setC] = useState<any>();
  const [text, setText] = useState('');
  const [list, setList] = useState<string[]>([]);
  const [lines, setLines] = useState(['', '', '']);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (!p.hideAfterSeconds) return;
    const timer = setTimeout(() => setHidden(true), p.hideAfterSeconds * 1000);
    return () => clearTimeout(timer);
  }, [p.hideAfterSeconds]);
  const toggle = (id: string) => setList(all => (all.includes(id) ? all.filter(x => x !== id) : [...all, id]));
  const submit = (move: Record<string, unknown>, ready = true) => <Button label={tr('SEND')} busy={busy} disabled={!ready} onPress={() => send(move)} />;

  switch (room.gameId) {
    case 'secret_circle':
      if (room.phase === 'talk') return <Button label={tr('I HAVE FINISHED TALKING')} busy={busy} onPress={() => send({ ready: true })} />;
      return (
        <>
          <Muted>{room.phase === 'night' ? 'Everyone picks someone, so no one gives themselves away.' : 'Who do you vote out?'}</Muted>
          <Options options={others.map(name)} values={others} field="target" send={send} busy={busy} />
        </>
      );
    case 'invisible_hand':
      if (room.phase === 'respond') {
        const offers = Object.entries<any>(p.offers ?? {}).filter(([, o]) => o.to === me);
        return (
          <>
            {!offers.length ? <Muted>{tr('Nobody made you an offer.')}</Muted> : null}
            <Wrap>{offers.map(([from, o]) => <Chip key={from} label={`${name(from)} gives ${o.give} for ${o.want}`} on={list.includes(from)} onPress={() => toggle(from)} />)}</Wrap>
            {submit({ accept: list })}
          </>
        );
      }
      return (
        <>
          <Muted>{tr('Offer to')}</Muted>
          <Pick items={others} value={a} onPick={setA} name={name} />
          <Muted>{tr('You give')}</Muted>
          <Pick items={p.goods ?? []} value={b} onPick={setB} />
          <Muted>{tr('You want')}</Muted>
          <Pick items={p.goods ?? []} value={c} onPick={setC} />
          {submit({ to: a, give: b, want: c }, !!(a && b && c))}
          <Button secondary label={tr('NO OFFER')} disabled={busy} onPress={() => send({})} />
        </>
      );
    case 'majority_trap':
      return (
        <>
          <Body>{p.question}</Body>
          <Muted>{tr('Your choice')}</Muted>
          <Pick items={range(p.options.length)} value={a} onPick={setA} name={i => p.options[i]} />
          <Muted>{tr('What will most people choose?')}</Muted>
          <Pick items={range(p.options.length)} value={b} onPick={setB} name={i => p.options[i]} />
          {submit({ option: a, guess: b }, a !== undefined && b !== undefined)}
        </>
      );
    case 'shadow_chase_360': {
      const shadow = mine.role === 'shadow';
      return (
        <>
          <Muted>{shadow ? 'You are the shadow (●). Move one square at most.' : 'Search for the shadow. A number is how many steps away that search was.'} {tr('The left and right edges join.')}</Muted>
          <ChaseBoard value={a} onPick={(column, row) => setA([column, row])}
            text={(column, row) => {
              if (shadow && mine.at[0] === column && mine.at[1] === row) return '●';
              const searched = (p.searched ?? []).find((s: any) => s.cell[0] === column && s.cell[1] === row);
              return searched ? String(searched.distance) : '';
            }} />
          {submit({ sector: a?.[0], ring: a?.[1] }, !!a)}
        </>
      );
    }
    case 'mind_palace':
      return (
        <>
          <Body>{p.question}</Body>
          {p.show?.length && !hidden ? <Body>{p.show.join('  ')}</Body> : null}
          <Field label={tr('Your answer (a number)')} value={text} onChangeText={setText} keyboardType="numbers-and-punctuation" />
          {submit({ value: Number(text) }, /^-?\d+$/.test(text.trim()))}
        </>
      );
    case 'one_choice_tower':
    case 'last_light_standing':
      return (
        <>
          <Muted>{tr('Floor')} {p.floor} · {p.standing} {tr('standing')}</Muted>
          <Options options={p.options} values={p.options} send={send} busy={busy} />
        </>
      );
    case 'dont_turn_around':
      return <Turn kind={p.kind} yaw={p.yaw} send={send} busy={busy} />;
    case 'territory_clash':
      return (
        <>
          <Muted>{tr('You are team')} {mine.team}{tr('. Answer, then pick a tile.')}</Muted>
          <Body>{p.question}</Body>
          <Pick items={range(p.options.length)} value={a} onPick={setA} name={i => p.options[i]} />
          <View style={styles.map}>
            {(p.map ?? []).map((t: any) => (
              <Pressable key={t.tile} accessibilityRole="button" accessibilityLabel={`Tile ${t.tile + 1} ${t.owner || 'free'}`}
                disabled={t.owner === mine.team} onPress={() => setB(t.tile)} style={[styles.tile, b === t.tile && styles.tileOn]}>
                <Body>{t.owner || '·'}</Body>
              </Pressable>
            ))}
          </View>
          {submit({ option: a, tile: b }, a !== undefined && b !== undefined)}
        </>
      );
    case 'picture_storm_360':
    case 'spot_change_360': {
      const things = (sector: number) => (p.scene ?? []).filter((x: any) => x.sector === sector).map((x: any) => `${x.colour} ${x.object}`).join('\n');
      return (
        <>
          {p.question ? <Body>{p.scene ? p.question : p.question.replace('Which way', 'Where')}</Body> : null}
          {p.scene ? <Picture text={things} /> : <Picture onPick={sector => { if (!busy) send({ sector }); }} />}
          {room.phase === 'look' ? <Button label={tr('I HAVE MEMORISED IT')} busy={busy} onPress={() => send({ ready: true })} />
            : p.scene ? <Options options={p.scene.map((x: any) => x.object)} values={p.scene.map((x: any) => x.object)} field="object" send={send} busy={busy} /> : null}
        </>
      );
    }
    case 'silent_mission':
      return (
        <>
          <Muted>{tr('You signal for')} {name(mine.youSignalFor)}{tr('. Their symbol:')} {mine.theirSymbol}</Muted>
          {room.phase === 'signal' ? (
            <>
              <Wrap>{(p.gestures ?? []).map((g: string) => <Chip key={g} label={label(g)} onPress={() => setList(all => [...all, g].slice(0, 5))} />)}</Wrap>
              <Body>{list.map(label).join(' · ') || 'Tap up to 5 gestures'}</Body>
              <Button secondary label={tr('CLEAR')} disabled={!list.length} onPress={() => setList([])} />
              {submit({ gestures: list }, !!list.length)}
            </>
          ) : (
            <>
              {Object.entries<string[]>(p.signals ?? {}).map(([id, g]) => <Muted key={id}>{name(id)}: {g.map(label).join(', ')}</Muted>)}
              <Muted>{tr('Which symbol is yours?')}</Muted>
              <Options options={p.symbols} values={p.symbols} field="symbol" send={send} busy={busy} />
            </>
          )}
        </>
      );
    case 'ai_mystery_case':
      return (
        <>
          <Body>{p.title}</Body>
          <Muted>{p.brief}</Muted>
          {Object.entries<string>(p.questionsAsked ?? {}).map(([i, line]) => <Muted key={i}>{p.suspects[Number(i)]}: “{line}”</Muted>)}
          <Pick items={range(p.suspects.length)} value={a} onPick={setA} name={i => p.suspects[i]} />
          <Button label={tr('QUESTION')} busy={busy} disabled={a === undefined} onPress={() => send({ type: 'ask', suspect: a })} />
          <Button secondary label={tr('ACCUSE (ONE WRONG AND YOU ARE OUT)')} disabled={a === undefined || busy} onPress={() => send({ type: 'accuse', suspect: a })} />
        </>
      );
    case 'chain_answer':
      return (
        <>
          <Body>{label(p.category)}{p.startsWith ? ` starting with “${p.startsWith.toUpperCase()}”` : ''}</Body>
          {p.used?.length ? <Muted>{tr('Used:')} {p.used.join(', ')}</Muted> : null}
          <Field label={tr('Your word')} value={text} onChangeText={setText} autoCapitalize="none" />
          {submit({ word: text.trim() }, !!text.trim())}
        </>
      );
    case 'two_truths_live':
      if (room.phase === 'write') {
        return (
          <>
            <Muted>{tr('Write two truths and one lie, then mark the lie.')}</Muted>
            {lines.map((line, i) => (
              <View key={i} style={{ gap: 4 }}>
                <Field value={line} maxLength={140} onChangeText={t => setLines(all => all.map((x, n) => (n === i ? t : x)))} />
                <Wrap><Chip label={tr('This is the lie')} on={a === i} onPress={() => setA(i)} /></Wrap>
              </View>
            ))}
            {submit({ statements: lines, lie: a }, a !== undefined && lines.every(x => x.trim()))}
          </>
        );
      }
      return (
        <>
          <Muted>{tr('Which one of')} {name(p.teller)}{tr('’s is the lie?')}</Muted>
          <Options options={p.statements} send={send} busy={busy} />
        </>
      );
    case 'secret_audience_mission':
      if (room.phase === 'act') {
        return (
          <>
            <Muted>{mine.mission ? `Your secret mission: ${label(mine.mission)}. Slip it past the others.` : 'Pick an emote.'}</Muted>
            <Options options={p.emotes} values={p.emotes} field="emote" send={send} busy={busy} />
          </>
        );
      }
      return (
        <>
          <Muted>{tr('Who had a secret mission?')}</Muted>
          <Options options={others.map(id => `${name(id)}: ${label(p.emotes?.[id] ?? 'nothing')}`)} values={others} field="target" send={send} busy={busy} />
        </>
      );
    case 'commentary_bingo':
    case 'hotspot_bingo':
      return (
        <>
          <View style={styles.map}>
            {(mine.card ?? []).map((call: string, i: number) => (
              <View key={call} style={[styles.square, (mine.marked ? mine.marked.includes(i) : p.called?.includes(call)) && styles.tileOn]}><Muted>{call}</Muted></View>
            ))}
          </View>
          {typeof mine.squaresToLine === 'number' ? <Muted>{mine.canClaim ? 'You have a line!' : `${mine.squaresToLine} to go for a line`}</Muted> : null}
          {p.called?.length ? <Muted>{tr('Latest:')} {p.called[p.called.length - 1]}</Muted> : null}
          <Button label={tr('BINGO!')} busy={busy} disabled={mine.canClaim === false} onPress={() => send({ claim: 'bingo' })} />
        </>
      );
    case 'gaze_predict':
      return (
        <>
          <Body>{p.question}</Body>
          <Tiles options={p.options} busy={busy} onPick={pick => send({ pick })} />
        </>
      );
    case 'next_event_prediction':
    case 'cricket_over_challenge':
      return (
        <>
          <Body>{p.question}</Body>
          <Options options={p.options} values={p.options} field="pick" send={send} busy={busy} />
        </>
      );
    case 'penalty_shootout':
    case 'darts':
    case 'seated_bowling':
      return <Skill game={room.gameId} sport={p.sport} send={send} busy={busy} />;
    case 'concert_lightstick':
      return <Lightstick beats={p.beatsMs} send={send} />;
    case 'scavenger_hunt_360':
      return (
        <>
          <Body>{tr('Find the')} {p.find}. {clueWords(p.clue)}.</Body>
          <Hunt send={send} busy={busy} />
        </>
      );
    case 'horse_racing_lounge':
      return <Options options={p.runners.map((r: any) => `${r.name} · form ${r.form}`)} field="horse" send={send} busy={busy} />;
    case 'private_texas_holdem': {
      const toCall = mine.toCall ?? 0;
      return (
        <>
          <Options options={['fold', toCall > 0 ? 'call' : 'check']} values={['fold', toCall > 0 ? 'call' : 'check']} field="action" send={send} busy={busy} />
          <Field label={`Raise to (at least ${p.minRaiseTo}, or all in)`} value={text} onChangeText={t => setText(t.replace(/\D/g, ''))} keyboardType="number-pad" />
          <Button secondary label={tr('RAISE')} disabled={!text || busy} onPress={() => send({ action: 'raise', to: Number(text) })} />
        </>
      );
    }
    default:
      // Quizzes and crowd votes: a question with options. Confidence also asks how sure.
      if (!p.options) return <Muted>{tr('Update the app to play this game.')}</Muted>;
      return (
        <>
          <Body>{p.question}</Body>
          {p.meter !== undefined ? <Muted>{tr('Meter:')} {p.meter} {tr('of 100')}</Muted> : null}
          {p.confidence ? (
            <>
              <Muted>{tr('How sure are you? A wrong answer costs what a right one wins.')}</Muted>
              <Pick items={[1, 2, 3]} value={a ?? 1} onPick={setA} name={n => ['Unsure', 'Fairly sure', 'Certain'][n - 1]} />
            </>
          ) : null}
          <Options options={p.options} busy={busy} send={m => send(p.confidence ? { ...m, confidence: a ?? 1 } : m)} />
        </>
      );
  }
}

/** What the table shows every player: pot, board and chips in Hold'em; the map's score elsewhere. */
export function Table({ room }: { room: Room }) {
  const p = room.public ?? {};
  const name = namer(room.players);
  if (room.gameId !== 'private_texas_holdem') return null;
  return (
    <>
      <Body>{tr('Board:')} {p.board?.length ? p.board.map(card).join(' ') : '—'}</Body>
      <Body>{tr('Your cards:')} {room.you?.private.cards?.map(card).join(' ') || '—'}</Body>
      <Muted>{tr('Pot')} {p.pot} {tr('· to call')} {room.you?.private.toCall ?? 0}</Muted>
      {Object.entries<number>(p.stacks ?? {}).map(([id, chips]) => (
        <Muted key={id}>{name(id)}: {chips}{p.folded?.includes(id) ? ' · folded' : ''}{p.toAct === id ? ' · to act' : ''}</Muted>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  target: { width: '100%', maxWidth: 300, aspectRatio: 1, alignSelf: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface },
  cross: { position: 'absolute', left: '50%', top: '50%', width: 8, height: 8, marginLeft: -4, marginTop: -4, borderRadius: 4, backgroundColor: colors.textDim },
  dot: { position: 'absolute', width: 16, height: 16, marginLeft: -8, marginTop: -8, borderRadius: 8, backgroundColor: colors.brand },
  pad: { height: 180, borderRadius: radius.md, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  padLit: { borderColor: colors.brand, backgroundColor: `${colors.brand}66` },
  map: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'center', width: '100%', maxWidth: 320 },
  tile: { width: '20%', aspectRatio: 1, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  tileOn: { borderColor: colors.brand, backgroundColor: `${colors.brand}33` },
  strip: { flexDirection: 'row' },
  spot: { width: '20%', aspectRatio: 1, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  square: { width: '33.33%', aspectRatio: 1, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', padding: 4 },
});
