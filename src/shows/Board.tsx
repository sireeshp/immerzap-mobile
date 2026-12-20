/** Flat boards for the games the server describes in directions around the player. */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, sizes } from '@/theme/tokens';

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

const styles = StyleSheet.create({
  board: { flexDirection: 'row', flexWrap: 'wrap', width: '100%' },
  cell: { minHeight: 48, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', padding: 2 },
  middle: { width: '33.33%' },
  on: { borderColor: colors.brand, backgroundColor: `${colors.brand}33` },
  text: { color: colors.text, fontSize: sizes.s, textAlign: 'center' },
});
