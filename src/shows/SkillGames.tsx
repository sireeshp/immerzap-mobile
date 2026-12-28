/**
 * Darts, penalties and bingo drawn like the real thing. The server holds every rule and score
 * (see "Reworked skill games"); these draw what it sends and collect one move.
 */
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { Body, Button, Chip, Muted, Wrap } from '@/components/ui';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { namer, type Room } from './api';
import { aimAt } from './gesture';
import { useDrag } from './Touch';
import { tr } from '@/i18n/tr';

type Send = (move: Record<string, unknown>) => void;
interface Props { room: Room; me: string; send: Send; busy: boolean }
interface Dart { x: number; y: number; score?: number; label?: string; bust?: boolean }

// ---------- Darts ----------

/** Clockwise from the top. */
const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const R = { bull: 3.7, outer: 9.4, trebleIn: 58, trebleOut: 63, doubleIn: 95, doubleOut: 100 };
const BOARD = { dark: '#15171d', light: '#e9dfc4', red: '#c8312b', green: '#1f8a4c', wire: '#9aa3b2' };

const polar = (r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [r * Math.cos(a), r * Math.sin(a)] as const;
};
/** A wedge between two radii and two angles. */
function wedge(r0: number, r1: number, a0: number, a1: number) {
  const [x0, y0] = polar(r1, a0), [x1, y1] = polar(r1, a1), [x2, y2] = polar(r0, a1), [x3, y3] = polar(r0, a0);
  return `M${x0} ${y0} A${r1} ${r1} 0 0 1 ${x1} ${y1} L${x2} ${y2} A${r0} ${r0} 0 0 0 ${x3} ${y3} Z`;
}

/** The board is a circle of radius 100 with y up; the picture flips y. */
export function Dartboard({ size, darts = [], sight }: { size: number; darts?: Dart[]; sight?: { x: number; y: number } }) {
  return (
    <Svg width={size} height={size} viewBox="-112 -112 224 224">
      <Circle r={108} fill="#0b0c10" />
      {ORDER.map((n, i) => {
        const a0 = i * 18 - 9, a1 = a0 + 18, even = i % 2 === 0;
        const base = even ? BOARD.dark : BOARD.light, ring = even ? BOARD.red : BOARD.green;
        return (
          <G key={n}>
            <Path d={wedge(R.outer, R.trebleIn, a0, a1)} fill={base} />
            <Path d={wedge(R.trebleIn, R.trebleOut, a0, a1)} fill={ring} />
            <Path d={wedge(R.trebleOut, R.doubleIn, a0, a1)} fill={base} />
            <Path d={wedge(R.doubleIn, R.doubleOut, a0, a1)} fill={ring} />
            <SvgText x={polar(106, i * 18)[0]} y={polar(106, i * 18)[1] + 3} fill="#f1f3f8" fontSize={9} fontWeight="bold" textAnchor="middle">{n}</SvgText>
          </G>
        );
      })}
      <Circle r={R.outer} fill={BOARD.green} />
      <Circle r={R.bull} fill={BOARD.red} />
      {ORDER.map((_, i) => { const [x, y] = polar(R.doubleOut, i * 18 - 9), [x2, y2] = polar(R.outer, i * 18 - 9); return <Line key={`w${i}`} x1={x} y1={y} x2={x2} y2={y2} stroke={BOARD.wire} strokeWidth={0.4} />; })}
      {darts.map((d, i) => (
        <G key={i} x={d.x} y={-d.y}>
          <Line x1={0} y1={0} x2={9} y2={-14} stroke="#cfd3dc" strokeWidth={1.6} />
          <Path d="M9 -14 l6 -4 l-1 7 z" fill={d.bust ? colors.live : colors.brand} />
          <Circle r={2} fill="#ffffff" stroke="#000" strokeWidth={0.6} />
        </G>
      ))}
      {sight ? <G x={sight.x} y={-sight.y}><Circle r={6} fill="none" stroke={colors.brand} strokeWidth={1.5} /><Line x1={-9} y1={0} x2={9} y2={0} stroke={colors.brand} strokeWidth={1} /><Line x1={0} y1={-9} x2={0} y2={9} stroke={colors.brand} strokeWidth={1} /></G> : null}
    </Svg>
  );
}

export function DartsGame({ room, me, send, busy }: Props) {
  const name = namer(room.players);
  const p = room.public ?? {};
  const [size, setSize] = useState(300);
  const [sight, setSight] = useState<{ x: number; y: number }>();
  const [mine, setMine] = useState<Dart[]>([]);
  const visit = useRef<number | undefined>(undefined);
  // The darts of this turn stay in the board; a new turn clears it.
  useEffect(() => { if (visit.current !== undefined && visit.current !== p.visit) setMine([]); visit.current = p.visit; }, [p.visit]);
  const lift = (x: number, y: number) => aimAt(x, y - size * 0.16, size);
  const ready = room.you?.yourTurn !== false && !busy;
  const pan = useDrag({
    start: (x, y) => setSight(lift(x, y)),
    move: (_dx, _dy, x, y) => setSight(lift(x, y)),
    end: (_dx, _dy, _ms, x, y) => {
      const aim = lift(x, y);
      setSight(undefined);
      if (!ready) return;
      setMine(m => [...m, { x: aim.x, y: aim.y }].slice(-3));
      send({ ...aim, power: 70 });
    },
  });
  const shots: Record<string, Dart> = room.lastReveal?.reveal?.shots ?? {};
  const last = shots[me];
  const served: Dart[] = p.darts?.[me] ?? [];
  const left: Record<string, number> = p.left ?? {};
  return (
    <>
      <View style={styles.scores}>
        {room.players.map(pl => (
          <View key={pl.userId} style={[styles.score, pl.userId === me && styles.scoreMe]}>
            <Text style={styles.scoreName} numberOfLines={1}>{pl.userId === me ? tr('You') : name(pl.userId)}</Text>
            <Text style={styles.scoreNum}>{left[pl.userId] ?? 301}</Text>
          </View>
        ))}
      </View>
      <Muted>{`${tr('Turn')} ${p.visit ?? 1} · ${tr('dart')} ${Math.min(3, p.dart ?? 1)} ${tr('of 3')}. ${tr('Drag to aim, let go to throw. Finish on exactly 0 with a double or the bull.')}`}</Muted>
      <View {...pan} accessible accessibilityLabel={tr('Dartboard')} style={styles.boardBox} onLayout={e => setSize(e.nativeEvent.layout.width || 300)}>
        <View pointerEvents="none"><Dartboard size={size} darts={served.length ? served : [...mine, ...(last && !mine.length ? [last] : [])]} sight={sight} /></View>
      </View>
      <Wrap>
        {([['Bull', 0, 0], ['Treble 20', 0, 60], ['Double 20', 0, 97]] as const).map(([l, x, y]) => (
          <Chip key={l} label={tr(l)} disabled={!ready} onPress={() => { setMine(m => [...m, { x, y }].slice(-3)); send({ x, y, power: 70 }); }} />
        ))}
      </Wrap>
      {last ? <Body>{last.bust ? tr('Bust! The turn does not count.') : `${last.label ?? ''}${last.score != null ? ` · ${last.score}` : ''}`}</Body> : null}
    </>
  );
}

// ---------- Penalty shootout ----------

const GOAL = { w: 260, h: 130 };

/** The goal seen from the penalty spot: posts, bar, net, keeper and the ball's mark. */
export function GoalView({ aim, shot, keeper }: { aim?: { x: number; y: number }; shot?: { x: number; y: number; result?: string }; keeper?: number }) {
  const px = (x: number) => 20 + ((x + 100) / 200) * (GOAL.w - 40);
  const py = (y: number) => GOAL.h - 14 - (y / 100) * (GOAL.h - 34);
  const kx = px((keeper ?? 0) * 55);
  return (
    <Svg width="100%" viewBox={`0 0 ${GOAL.w} ${GOAL.h}`}>
      <Rect width={GOAL.w} height={GOAL.h} fill="#1c5a2f" />
      <Rect x={20} y={20} width={GOAL.w - 40} height={GOAL.h - 34} fill="#10141b" />
      {Array.from({ length: 14 }, (_, i) => <Line key={`v${i}`} x1={20 + (i * (GOAL.w - 40)) / 13} y1={20} x2={20 + (i * (GOAL.w - 40)) / 13} y2={GOAL.h - 14} stroke="#394152" strokeWidth={0.6} />)}
      {Array.from({ length: 8 }, (_, i) => <Line key={`h${i}`} x1={20} y1={20 + (i * (GOAL.h - 34)) / 7} x2={GOAL.w - 20} y2={20 + (i * (GOAL.h - 34)) / 7} stroke="#394152" strokeWidth={0.6} />)}
      <Rect x={20} y={GOAL.h - 14} width={GOAL.w - 40} height={2} fill="#ffffff" />
      {keeper !== undefined ? (
        <G>
          <Rect x={kx - 14} y={GOAL.h - 64} width={28} height={50} rx={6} fill="#f4c20d" />
          <Circle cx={kx} cy={GOAL.h - 72} r={8} fill="#e8b98c" />
          <Line x1={kx - 14} y1={GOAL.h - 52} x2={kx - 30} y2={GOAL.h - 66} stroke="#f4c20d" strokeWidth={5} />
          <Line x1={kx + 14} y1={GOAL.h - 52} x2={kx + 30} y2={GOAL.h - 66} stroke="#f4c20d" strokeWidth={5} />
        </G>
      ) : null}
      <Rect x={18} y={18} width={4} height={GOAL.h - 30} fill="#ffffff" />
      <Rect x={GOAL.w - 22} y={18} width={4} height={GOAL.h - 30} fill="#ffffff" />
      <Rect x={18} y={18} width={GOAL.w - 36} height={4} fill="#ffffff" />
      {aim ? <G x={px(aim.x)} y={py(aim.y)}><Circle r={9} fill="none" stroke={colors.brand} strokeWidth={2} /><Circle r={2} fill={colors.brand} /></G> : null}
      {shot ? <G x={px(shot.x)} y={py(shot.y)}><Circle r={7} fill="#ffffff" stroke="#000" strokeWidth={1.5} /></G> : null}
    </Svg>
  );
}

const RESULT: Record<string, string> = { goal: 'GOAL!', saved: 'Saved!', wide: 'Wide', over: 'Over the bar', post: 'Off the post' };
const POWER = [['Soft', 45], ['Medium', 70], ['Hard', 95]] as const;
const DIVES = [['Left', -1], ['Middle', 0], ['Right', 1]] as const;

export function PenaltyGame({ room, me, send, busy }: Props) {
  const name = namer(room.players);
  const p = room.public ?? {};
  const [aim, setAim] = useState<{ x: number; y: number }>({ x: 0, y: 50 });
  const [power, setPower] = useState(70);
  const [dive, setDive] = useState<-1 | 0 | 1>(0);
  const [w, setW] = useState(300);
  const set = (x: number, y: number) => {
    const gx = ((x / w) * (GOAL.w) - 20) / (GOAL.w - 40);
    const gy = (GOAL.h - 14 - (y / w) * GOAL.w) / (GOAL.h - 34);
    setAim({ x: Math.max(-100, Math.min(100, Math.round(gx * 200 - 100))), y: Math.max(0, Math.min(100, Math.round(gy * 100))) });
  };
  const pan = useDrag({ start: (x, y) => set(x, y), move: (_a, _b, x, y) => set(x, y), end: (_a, _b, _c, x, y) => set(x, y) });
  const shots: Record<string, { result?: string; x: number; y: number; keeper?: string; dive?: number }> = room.lastReveal?.reveal?.shots ?? {};
  const mineShot = shots[me];
  const goals: Record<string, number> = p.goals ?? {};
  // `keepers` maps each shooter to the player keeping against them: I keep for whoever's keeper is me.
  const keepers: Record<string, string> = p.keepers ?? {};
  const keeps = Object.keys(keepers).find(k => keepers[k] === me);
  const against = keeps ? shots[keeps] : undefined;
  return (
    <>
      <View style={styles.scores}>
        {room.players.map(pl => (
          <View key={pl.userId} style={[styles.score, pl.userId === me && styles.scoreMe]}>
            <Text style={styles.scoreName} numberOfLines={1}>{pl.userId === me ? tr('You') : name(pl.userId)}</Text>
            <Text style={styles.scoreNum}>{goals[pl.userId] ?? 0}</Text>
          </View>
        ))}
      </View>
      <Muted>{p.suddenDeath ? tr('Sudden death: score and keep it level or lose.') : `${tr('Round')} ${room.round ?? 1} ${tr('of')} ${room.rounds ?? 5}`}</Muted>
      {mineShot ? <Body>{`${tr('Your shot')}: ${tr(RESULT[mineShot.result ?? ''] ?? mineShot.result ?? '')}`}</Body> : null}
      {against ? <Body>{`${name(keeps!)}${tr("'s shot against you")}: ${tr(against.result === 'saved' ? 'Saved!' : against.result === 'goal' ? 'Goal against you' : (RESULT[against.result ?? ''] ?? against.result ?? ''))}`}</Body> : null}
      <Muted>{tr('1. Tap or drag in the goal to place your shot, then pick the power.')}</Muted>
      <View {...pan} accessible accessibilityLabel={tr('Goal')} onLayout={e => setW(e.nativeEvent.layout.width || 300)} style={styles.goalBox}>
        <View pointerEvents="none"><GoalView aim={aim} shot={mineShot && !room.you?.moved ? mineShot : undefined} keeper={mineShot?.dive} /></View>
      </View>
      <Wrap>{POWER.map(([l, v]) => <Chip key={l} label={tr(l)} on={power === v} onPress={() => setPower(v)} />)}</Wrap>
      <Muted>{keeps ? `${tr('2. You keep for')} ${name(keeps)}. ${tr('Which way do you dive?')}` : tr('2. Which way do you dive when it is your turn to keep?')}</Muted>
      <Wrap>{DIVES.map(([l, v]) => <Chip key={l} label={tr(l)} on={dive === v} onPress={() => setDive(v)} />)}</Wrap>
      <Button label={tr('SHOOT')} busy={busy} disabled={room.you?.moved} onPress={() => send({ x: aim.x, y: aim.y, power, dive })} />
    </>
  );
}

// ---------- Bingo ----------

const LETTERS = ['B', 'I', 'N', 'G', 'O'];

export function BingoGame({ room, send, busy }: Props) {
  const p = room.public ?? {};
  const mine = room.you?.private ?? {};
  const card: number[] = mine.card ?? [];
  const marked: number[] = mine.marked ?? [];
  const called: number[] = (p.called ?? []).map((c: unknown) => Number(c));
  const last = p.last as { letter: string; number: number; label?: string } | undefined;
  const [w, setW] = useState(300);
  const cell = Math.min(60, Math.floor((w - 8) / 5) - 4);
  // `marked` lists the squares the server has marked; without it, a square is marked when its number was called.
  const isMarked = (i: number, n: number) => n === 0 || (mine.marked ? marked.includes(i) : called.includes(n));
  return (
    <>
      <View style={styles.cage}>
        <Text style={styles.cageLabel}>{last ? tr('Last number') : tr('Waiting for the first ball')}</Text>
        {last ? (
          <View style={styles.ball}><Text style={styles.ballLetter}>{last.letter}</Text><Text style={styles.ballNum}>{last.number}</Text></View>
        ) : null}
        <Muted>{`${called.length} ${tr('of 75 called')}`}</Muted>
      </View>
      <View onLayout={e => setW(e.nativeEvent.layout.width || 300)} style={styles.card}>
        <View style={styles.row}>{LETTERS.map(l => <Text key={l} style={[styles.head, { width: cell + 4 }]}>{l}</Text>)}</View>
        {[0, 1, 2, 3, 4].map(r => (
          <View key={r} style={styles.row}>
            {[0, 1, 2, 3, 4].map(c => {
              const i = r * 5 + c, n = card[i] ?? 0, on = isMarked(i, n);
              return (
                <View key={c} style={[styles.sq, { width: cell, height: cell }, on && styles.sqOn, n === 0 && styles.sqFree]}>
                  <Text style={[styles.sqText, on && styles.sqTextOn]}>{n === 0 ? '★' : n}</Text>
                </View>
              );
            })}
          </View>
        ))}
      </View>
      {typeof mine.squaresToLine === 'number' ? <Muted>{mine.canClaim ? tr('You have a line!') : `${mine.squaresToLine} ${tr('to go for a line')}`}</Muted> : null}
      <Button label={tr('BINGO!')} busy={busy} disabled={!mine.canClaim} onPress={() => send({ claim: 'bingo' })} />
      <Muted>{tr('Called so far')}</Muted>
      <View style={styles.called}>
        {LETTERS.map((l, c) => (
          <View key={l} style={styles.calledRow}>
            <Text style={styles.calledHead}>{l}</Text>
            {Array.from({ length: 15 }, (_, k) => c * 15 + k + 1).map(n => (
              <Text key={n} style={[styles.calledNum, called.includes(n) && styles.calledOn]}>{n}</Text>
            ))}
          </View>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  scores: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  score: { minWidth: 88, flexGrow: 1, padding: spacing.s, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center' },
  scoreMe: { borderColor: colors.brand },
  scoreName: { color: colors.textMuted, fontSize: sizes.xs },
  scoreNum: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  boardBox: { width: '100%', maxWidth: 360, aspectRatio: 1, alignSelf: 'center' },
  goalBox: { width: '100%', maxWidth: 420, alignSelf: 'center', borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  cage: { alignItems: 'center', gap: spacing.s, padding: spacing.m, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  cageLabel: { color: colors.textMuted, fontSize: sizes.s },
  ball: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#f4f0e6', alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: colors.brand },
  ballLetter: { color: colors.brand, fontSize: sizes.l, fontWeight: '900' },
  ballNum: { color: '#111', fontSize: 34, fontWeight: '900' },
  card: { alignSelf: 'center', gap: 4, padding: spacing.s, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', gap: 4, justifyContent: 'center' },
  head: { textAlign: 'center', color: colors.brand, fontSize: sizes.l, fontWeight: '900' },
  sq: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, borderWidth: 1, borderColor: colors.borderHi, backgroundColor: colors.void },
  sqOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  sqFree: { backgroundColor: `${colors.brand}55` },
  sqText: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  sqTextOn: { color: colors.textInverse },
  called: { gap: 2 },
  calledRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  calledHead: { width: 14, color: colors.brand, fontWeight: '900', fontSize: sizes.xs },
  calledNum: { flex: 1, textAlign: 'center', color: colors.textDim, fontSize: 9 },
  calledOn: { color: colors.textInverse, backgroundColor: colors.brand, borderRadius: 3, overflow: 'hidden' },
});
