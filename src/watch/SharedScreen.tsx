/** What someone has put up for the whole party: a panel of the video, or a tactics board. */
import { useState } from 'react';
import { Pressable, StyleSheet, View, Text, type GestureResponderEvent } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import { ContextPanelView } from '@/components/ContextPanelView';
import { colors, radius, sizes, spacing } from '@/theme/tokens';

export interface Marker { x: number; y: number; label?: string; side: 'home' | 'away' | 'ball' }
interface Board { markers?: Marker[]; lines?: { points: { x: number; y: number }[] }[] }
export interface Shared { kind: string; title: string; memberId: string; sharedBy: string; version: number; data: unknown }

const PANELS: Record<string, string> = { lineups: 'lineup', stats: 'stats', timeline: 'timeline', merch: 'merch' };
export const SHARE_KINDS = [['lineups', 'Line-ups'], ['stats', 'Stats'], ['timeline', 'Timeline'], ['merch', 'Shop']] as const;
const SIDE = { home: '#4A73F2', away: '#F25A5A', ball: '#FFD94D' };

function Pitch({ board, onTap }: { board: Board; onTap?: (x: number, y: number) => void }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const tap = (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    if (size.w) onTap?.(clamp(locationX / size.w), clamp(locationY / size.h));
  };
  return (
    <Pressable style={styles.pitch} disabled={!onTap} onPress={tap} accessibilityLabel="Tactics board"
      onLayout={e => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {/* Nothing on the board takes touches, so a tap is always measured from its corner. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={styles.halfway} />
        <Svg width={size.w} height={size.h}>
          {board.lines?.map((l, i) => <Polyline key={i} points={l.points.map(p => `${p.x * size.w},${p.y * size.h}`).join(' ')} fill="none" stroke="#fff" strokeWidth={2} />)}
        </Svg>
        {board.markers?.map((m, i) => (
          <View key={i} style={[styles.marker, { left: m.x * size.w - 11, top: m.y * size.h - 11, backgroundColor: SIDE[m.side] }]}>
            <Text style={styles.label}>{m.label}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

export function SharedScreen({ shared }: { shared: Shared }) {
  return (
    <View style={styles.box}>
      <Text style={styles.by}>{shared.title} · shared by {shared.sharedBy}</Text>
      {shared.kind === 'board' ? <Pitch board={(shared.data ?? {}) as Board} />
        : <ContextPanelView panel={{ panelId: 'shared', panelType: PANELS[shared.kind], title: shared.title, payload: shared.data as never }} />}
    </View>
  );
}

/** Place players and the ball by tapping, then share the board. */
export function BoardEditor({ onShare }: { onShare: (markers: Marker[]) => void }) {
  const [side, setSide] = useState<Marker['side']>('home');
  const [markers, setMarkers] = useState<Marker[]>([]);
  const add = (x: number, y: number) => setMarkers(all => {
    if (all.length >= 30) return all;
    const label = side === 'ball' ? '' : String(all.filter(m => m.side === side).length + 1);
    return [...all.filter(m => side !== 'ball' || m.side !== 'ball'), { x, y, side, label }];
  });
  const button = (label: string, onPress: () => void, on?: boolean) => (
    <Pressable key={label} accessibilityRole="button" style={[styles.button, on && { borderColor: colors.brand }]} onPress={onPress}>
      <Text style={styles.by}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={styles.box}>
      <Pitch board={{ markers }} onTap={add} />
      <View style={styles.row}>
        {(['home', 'away', 'ball'] as const).map(s => button(s, () => setSide(s), side === s))}
        {button('Clear', () => setMarkers([]))}
        {button('Share board', () => markers.length && onShare(markers))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.s, paddingVertical: spacing.s },
  by: { color: colors.textMuted, fontSize: sizes.s },
  pitch: { width: '100%', aspectRatio: 1.6, backgroundColor: '#14532D', borderRadius: radius.md, overflow: 'hidden' },
  halfway: { position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, backgroundColor: '#ffffff66' },
  marker: { position: 'absolute', width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  label: { color: '#000', fontSize: 11, fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  button: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.m, paddingVertical: 6 },
});
