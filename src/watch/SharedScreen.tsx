/** What someone has put up for the whole party: a panel of the video, or a tactics board. */
import { useState } from 'react';
import { Pressable, StyleSheet, View, Text, type GestureResponderEvent } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import { ContextPanelView } from '@/components/ContextPanelView';
import { videoColors as colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export interface Marker { x: number; y: number; label?: string; side: 'home' | 'away' | 'ball' }
export interface Line { points: { x: number; y: number }[] }
interface Board { markers?: Marker[]; lines?: Line[] }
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
    <Pressable style={styles.pitch} disabled={!onTap} onPress={tap} accessibilityLabel={tr('Tactics board')}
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

const drawnAt = ({ videoSec = 0 }: { videoSec?: number }) => !videoSec ? 'It shows on the video above.'
  : `Drawn at ${Math.floor(videoSec / 60)}:${String(Math.floor(videoSec % 60)).padStart(2, '0')}. It shows on the video above around that moment.`;

export function SharedScreen({ shared }: { shared: Shared }) {
  return (
    <View style={styles.box}>
      <Text style={styles.by}>{shared.title} {tr('· shared by')} {shared.sharedBy}</Text>
      {shared.kind === 'overlay' ? <Text style={styles.by}>{drawnAt(shared.data as { videoSec?: number })}</Text>
        : shared.kind === 'board' ? <Pitch board={(shared.data ?? {}) as Board} />
        : <ContextPanelView panel={{ panelId: 'shared', panelType: PANELS[shared.kind], title: shared.title, payload: shared.data as never }} />}
    </View>
  );
}

/** Tap to place players and the ball, or to draw a line point by point, then share the board. */
export function BoardEditor({ onShare }: { onShare: (markers: Marker[], lines: Line[]) => void }) {
  const [tool, setTool] = useState<Marker['side'] | 'line'>('home');
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [current, setCurrent] = useState<Line['points']>([]);
  // A line needs two points; the server takes 30 lines of 60.
  const drawn = current.length > 1 ? [...lines, { points: current }].slice(0, 30) : lines;

  const add = (x: number, y: number) => {
    if (tool === 'line') return setCurrent(all => [...all, { x, y }].slice(0, 60));
    setMarkers(all => {
      if (all.length >= 30) return all;
      const label = tool === 'ball' ? '' : String(all.filter(m => m.side === tool).length + 1);
      return [...all.filter(m => tool !== 'ball' || m.side !== 'ball'), { x, y, side: tool, label }];
    });
  };
  const choose = (next: typeof tool) => { setLines(drawn); setCurrent([]); setTool(next); };
  const button = (label: string, onPress: () => void, on?: boolean) => (
    <Pressable key={label} accessibilityRole="button" style={[styles.button, on && { borderColor: colors.brand }]} onPress={onPress}>
      <Text style={styles.by}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={styles.box}>
      <Pitch board={{ markers, lines: current.length > 1 ? [...lines, { points: current }] : lines }} onTap={add} />
      <View style={styles.row}>
        {(['home', 'away', 'ball', 'line'] as const).map(t => button(t, () => choose(t), tool === t))}
        {tool === 'line' ? button('New line', () => choose('line')) : null}
        {button('Clear', () => { setMarkers([]); setLines([]); setCurrent([]); })}
        {button('Share board', () => { if (markers.length || drawn.length) onShare(markers, drawn); })}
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
