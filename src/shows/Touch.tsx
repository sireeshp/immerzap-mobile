/**
 * Touch Edition controls: flick, drag and release, and looking around with a
 * finger or with the phone. The server scores them; these only collect.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { useScrollLock } from '@/components/layout';
import { Body, Chip, Muted, Wrap } from '@/components/ui';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { aimAt, dragView, pointInView, swipeShot, VIEW_PITCH, VIEW_YAW, wrapYaw } from './gesture';
import { Lane, Pitch } from './Scenes';
import { tr } from '@/i18n/tr';

export interface Look { yaw: number; pitch: number }

interface Gesture {
  start?: (x: number, y: number) => void;
  move?: (dx: number, dy: number, x: number, y: number) => void;
  end: (dx: number, dy: number, ms: number, x: number, y: number) => void;
}

/** A finger on a surface, with the page held still while it is down. */
export function useDrag(handlers: Gesture) {
  const lock = useScrollLock();
  const latest = useRef(handlers);
  latest.current = handlers;
  const began = useRef({ at: 0, x: 0, y: 0 });
  useEffect(() => () => lock(false), []);
  return useMemo(() => {
    const point = (dx: number, dy: number) => [began.current.x + dx, began.current.y + dy] as const;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: e => {
        lock(true);
        began.current = { at: Date.now(), x: e.nativeEvent.locationX ?? 0, y: e.nativeEvent.locationY ?? 0 };
        latest.current.start?.(began.current.x, began.current.y);
      },
      onPanResponderMove: (_, g) => latest.current.move?.(g.dx, g.dy, ...point(g.dx, g.dy)),
      onPanResponderRelease: (_, g) => { lock(false); latest.current.end(g.dx, g.dy, Date.now() - began.current.at, ...point(g.dx, g.dy)); },
      onPanResponderTerminate: () => lock(false),
    }).panHandlers;
  }, []);
}

/** Flick up to shoot or bowl. */
export function SwipePad({ sport, busy, onShot }: { sport: string; busy: boolean; onShot: (shot: { x: number; y: number; power: number }) => void }) {
  const [size, setSize] = useState(1);
  const [shot, setShot] = useState<{ x: number; y: number; power: number }>();
  const pan = useDrag({
    end: (dx, dy, ms) => {
      const next = busy ? null : swipeShot(dx, dy, ms, size);
      if (!next) return;
      setShot(next);
      onShot(next);
    },
  });
  return (
    <>
      <Muted>{sport === 'bowling' ? 'Swipe up the lane to bowl. Faster is harder.' : 'Swipe towards the goal. Direction aims, speed is power.'}</Muted>
      <View {...pan} accessible accessibilityLabel={sport === 'bowling' ? 'Bowling lane' : 'Goal'} style={styles.board} onLayout={e => setSize(e.nativeEvent.layout.width || 1)}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>{sport === 'bowling' ? <Lane /> : <Pitch />}</View>
        <Text pointerEvents="none" style={styles.hint}>{shot ? `Power ${shot.power}` : '↑ SWIPE'}</Text>
      </View>
    </>
  );
}

/** Drag to aim, let go to throw. The sight sits above the finger so it can be seen. */
export function DragAim({ busy, onThrow }: { busy: boolean; onThrow: (aim: { x: number; y: number; power: number }) => void }) {
  const [size, setSize] = useState(1);
  const [sight, setSight] = useState<{ x: number; y: number }>();
  const lift = (x: number, y: number) => aimAt(x, y - size * 0.18, size);
  const pan = useDrag({
    start: (x, y) => setSight(lift(x, y)),
    move: (_dx, _dy, x, y) => setSight(lift(x, y)),
    end: (_dx, _dy, _ms, x, y) => {
      const aim = lift(x, y);
      setSight(aim);
      if (!busy) onThrow({ ...aim, power: 70 });
    },
  });
  return (
    <>
      <Muted>{tr('Drag to aim, let go to throw.')}</Muted>
      <View {...pan} accessible accessibilityLabel={tr('Dartboard')} style={styles.board} onLayout={e => setSize(e.nativeEvent.layout.width || 1)}>
        <View pointerEvents="none" style={styles.ring} />
        <View pointerEvents="none" style={styles.bull} />
        {sight ? <View pointerEvents="none" style={[styles.dot, { left: `${(sight.x + 100) / 2}%`, top: `${(100 - sight.y) / 2}%` }]} /> : null}
      </View>
    </>
  );
}

/**
 * Where the phone points, as a change from where it pointed when switched on.
 * Null when the phone cannot say, so the finger is the only way.
 */
function useMotion(on: boolean, apply: (yaw: number, pitch: number) => void) {
  const latest = useRef(apply);
  latest.current = apply;
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (!on) return;
    let sub: { remove: () => void } | undefined;
    let gone = false;
    let first: { alpha: number; beta: number } | undefined;
    (async () => {
      const { DeviceMotion } = require('expo-sensors') as typeof import('expo-sensors');
      if (!(await DeviceMotion.isAvailableAsync()) || !(await DeviceMotion.requestPermissionsAsync()).granted) return setMissing(true);
      if (gone) return;
      DeviceMotion.setUpdateInterval(100);
      sub = DeviceMotion.addListener(({ rotation }) => {
        if (!rotation) return;
        first ??= { alpha: rotation.alpha, beta: rotation.beta };
        const degrees = 180 / Math.PI;
        latest.current(wrapYaw((first.alpha - rotation.alpha) * degrees), (rotation.beta - first.beta) * degrees);
      });
    })().catch(() => setMissing(true));
    return () => { gone = true; sub?.remove(); };
  }, [on]);
  return missing;
}

const MARKS = [-180, -135, -90, -45, 0, 45, 90, 135];
const NAMES: Record<number, string> = { 0: 'ahead', 45: 'ahead right', 90: 'right', 135: 'behind right', [-180]: 'behind', [-135]: 'behind left', [-90]: 'left', [-45]: 'ahead left' };

/**
 * A window onto the circle around the player. Drag it, or move the phone; a
 * touch that does not travel picks the spot under the finger.
 */
export function LookAround({ label, view, onView, onPick, light, picked }: {
  label: string; view: Look; onView: (view: Look) => void; onPick?: (spot: Look) => void;
  /** A direction something is shining in. */
  light?: number; picked?: Look;
}) {
  const [size, setSize] = useState({ w: 1, h: 1 });
  const [motion, setMotion] = useState(false);
  const from = useRef(view);
  const missing = useMotion(motion, (yaw, pitch) => onView({ yaw: Math.round(yaw), pitch: Math.max(-30, Math.min(30, Math.round(pitch))) }));
  const pan = useDrag({
    start: () => { from.current = view; },
    move: (dx, dy) => { if (!motion) onView(dragView(from.current, dx, dy, size.w, size.h)); },
    end: (dx, dy, _ms, x, y) => {
      if (Math.hypot(dx, dy) < 8) onPick?.(pointInView(view, x, y, size.w, size.h));
    },
  });
  const left = (yaw: number) => (wrapYaw(yaw - view.yaw) / VIEW_YAW + 0.5) * size.w;
  const top = (pitch: number) => (0.5 - (pitch - view.pitch) / VIEW_PITCH) * size.h;
  const seen = (yaw: number) => Math.abs(wrapYaw(yaw - view.yaw)) <= VIEW_YAW / 2;
  return (
    <>
      <View {...pan} accessible accessibilityLabel={label} style={styles.view}
        onLayout={e => setSize({ w: e.nativeEvent.layout.width || 1, h: e.nativeEvent.layout.height || 1 })}>
        {MARKS.filter(seen).map(yaw => (
          <View key={yaw} pointerEvents="none" style={[styles.mark, { left: left(yaw) - 40 }]}>
            <Text style={styles.markText}>{NAMES[yaw]}</Text>
          </View>
        ))}
        {light !== undefined && seen(light) ? <Text pointerEvents="none" style={[styles.light, { left: left(light) - 16 }]}>✦</Text> : null}
        {picked && seen(picked.yaw) ? <View pointerEvents="none" style={[styles.pick, { left: left(picked.yaw) - 8, top: top(picked.pitch) - 8 }]} /> : null}
        <View pointerEvents="none" style={styles.centre} />
      </View>
      {light !== undefined && !seen(light) ? <Body>{wrapYaw(light - view.yaw) < 0 ? '← A light to your left' : 'A light to your right →'}</Body> : null}
      <Wrap><Chip label={tr('Move the phone to look')} on={motion} onPress={() => setMotion(!motion)} /></Wrap>
      {missing ? <Muted>{tr('This phone cannot sense its direction. Drag the view instead.')}</Muted> : null}
    </>
  );
}

/** Large targets for "which player, zone or object". */
export function Tiles({ options, busy, onPick }: { options: string[]; busy: boolean; onPick: (option: string) => void }) {
  return (
    <View style={styles.tiles}>
      {options.map(o => (
        <Pressable key={o} accessibilityRole="button" disabled={busy} onPress={() => onPick(o)} style={({ pressed }) => [styles.tile, pressed && styles.tileOn]}>
          <Text style={styles.tileText}>{o.replace(/_/g, ' ')}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { width: '100%', maxWidth: 320, aspectRatio: 1, alignSelf: 'center', overflow: 'hidden', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  hint: { color: '#ffffffcc', fontSize: sizes.l, fontWeight: '800' },
  ring: { position: 'absolute', width: '70%', height: '70%', borderRadius: 999, borderWidth: 2, borderColor: colors.border },
  bull: { position: 'absolute', width: '12%', height: '12%', borderRadius: 999, borderWidth: 2, borderColor: colors.live },
  dot: { position: 'absolute', width: 16, height: 16, marginLeft: -8, marginTop: -8, borderRadius: 8, backgroundColor: colors.brand },
  view: { width: '100%', height: 220, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface },
  mark: { position: 'absolute', top: 0, bottom: 0, width: 80, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: spacing.s, borderColor: colors.border },
  markText: { color: colors.textDim, fontSize: sizes.xs },
  light: { position: 'absolute', top: '40%', width: 32, textAlign: 'center', color: colors.brand, fontSize: 32 },
  pick: { position: 'absolute', width: 16, height: 16, borderRadius: 8, backgroundColor: colors.brand },
  centre: { position: 'absolute', left: '50%', top: '50%', width: 24, height: 24, marginLeft: -12, marginTop: -12, borderRadius: 12, borderWidth: 2, borderColor: colors.textDim },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: 88, alignItems: 'center', justifyContent: 'center', padding: spacing.m, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface },
  tileOn: { borderColor: colors.brand, backgroundColor: `${colors.brand}33` },
  tileText: { color: colors.text, fontSize: sizes.m, fontWeight: '700', textAlign: 'center' },
});
