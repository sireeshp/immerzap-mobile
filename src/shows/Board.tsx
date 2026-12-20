/** Flat boards for the games the server describes in directions around the player. */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes } from '@/theme/tokens';

// Sectors 0-7 go clockwise from the top; this is where each sits in a 3x3 picture.
const CELLS = [7, 0, 1, 6, -1, 2, 5, 4, 3];
export const POSITIONS = ['top', 'top right', 'right', 'bottom right', 'bottom', 'bottom left', 'left', 'top left'];

function Cell({ width, text, on, label, onPress }: { width: `${number}%`; text: string; on?: boolean; label: string; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!onPress} onPress={onPress} style={[styles.cell, { width }, on && styles.on]}>
      <Text style={styles.text}>{text}</Text>
    </Pressable>
  );
}

/** A picture in nine squares; the middle one is empty. */
export function Picture({ text, value, onPick }: { text?: (sector: number) => string; value?: number; onPick?: (sector: number) => void }) {
  return (
    <View style={styles.board}>
      {CELLS.map(s => (s < 0 ? <View key={s} style={styles.middle} /> : (
        <Cell key={s} width="33.33%" label={POSITIONS[s]} text={text?.(s) ?? ''} on={value === s} onPress={onPick && (() => onPick(s))} />
      )))}
    </View>
  );
}

/** Shadow chase: eight columns by three rows. The left and right edges join. */
export function ChaseBoard({ text, value, onPick }: { text: (column: number, row: number) => string; value?: [number, number]; onPick: (column: number, row: number) => void }) {
  return (
    <View style={styles.board}>
      {[0, 1, 2].flatMap(row => [0, 1, 2, 3, 4, 5, 6, 7].map(column => (
        <Cell key={`${column}-${row}`} width="12.5%" label={`Column ${column + 1}, row ${row + 1}`} text={text(column, row)}
          on={value?.[0] === column && value?.[1] === row} onPress={() => onPick(column, row)} />
      )))}
    </View>
  );
}

/** Scavenger hunt: tap a place on a wide picture. Across is -180 to 180, down is 30 to -30. */
export function HuntPicture({ onPick }: { onPick: (yaw: number, pitch: number) => void }) {
  const [size, setSize] = useState({ w: 1, h: 1 });
  const [at, setAt] = useState<{ x: number; y: number }>();
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return (
    <Pressable accessibilityLabel="Picture to search" style={styles.wide}
      onLayout={e => setSize({ w: e.nativeEvent.layout.width || 1, h: e.nativeEvent.layout.height || 1 })}
      onPress={e => {
        const x = clamp(e.nativeEvent.locationX / size.w);
        const y = clamp(e.nativeEvent.locationY / size.h);
        setAt({ x, y });
        onPick(Math.round(x * 360 - 180), Math.round(30 - y * 60));
      }}>
      {at ? <View pointerEvents="none" style={[styles.dot, { left: at.x * size.w - 8, top: at.y * size.h - 8 }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  board: { flexDirection: 'row', flexWrap: 'wrap', width: '100%' },
  cell: { minHeight: 48, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', padding: 2 },
  middle: { width: '33.33%' },
  on: { borderColor: colors.brand, backgroundColor: `${colors.brand}33` },
  text: { color: colors.text, fontSize: sizes.s, textAlign: 'center' },
  wide: { width: '100%', aspectRatio: 2, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface },
  dot: { position: 'absolute', width: 16, height: 16, borderRadius: 8, backgroundColor: colors.brand },
});
