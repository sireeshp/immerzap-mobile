/** Lines drawn on a flat video. Points are fractions of the frame, so every screen shows the same place. */
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import type { Line, Marker } from './SharedScreen';

const INK = '#FFD94D';
const clamp = (v: number) => Math.min(1, Math.max(0, v));

export function VideoDrawing({ lines = [], markers = [], onStroke }: {
  lines?: Line[]; markers?: Marker[];
  /** Set to let a finger draw. */
  onStroke?: (points: Line['points']) => void;
}) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const stroke = useRef<Line['points']>([]);
  const [current, setCurrent] = useState<Line['points']>([]);
  useEffect(() => { if (!onStroke) { stroke.current = []; setCurrent([]); } }, [!!onStroke]);

  const add = (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    if (!size.w || stroke.current.length >= 60) return;
    const point = { x: clamp(locationX / size.w), y: clamp(locationY / size.h) };
    const last = stroke.current[stroke.current.length - 1];
    // The server takes 60 points a line, so points close together are skipped.
    if (last && Math.hypot(point.x - last.x, point.y - last.y) < 0.015) return;
    stroke.current = [...stroke.current, point];
    setCurrent(stroke.current);
  };
  const end = () => {
    if (stroke.current.length > 1) onStroke?.(stroke.current);
    stroke.current = [];
    setCurrent([]);
  };
  const all = current.length > 1 ? [...lines, { points: current }] : lines;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={onStroke ? 'box-only' : 'none'}
      accessibilityLabel={onStroke ? 'Draw on the video' : 'Drawing on the video'}
      onLayout={e => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      onStartShouldSetResponder={() => !!onStroke}
      onResponderTerminationRequest={() => false}
      onResponderGrant={e => { stroke.current = []; add(e); }}
      onResponderMove={add}
      onResponderRelease={end}
      onResponderTerminate={end}
    >
      <Svg width={size.w} height={size.h}>
        {all.map((l, i) => <Polyline key={i} points={l.points.map(p => `${p.x * size.w},${p.y * size.h}`).join(' ')} fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />)}
      </Svg>
      {markers.map((m, i) => (
        <View key={i} style={[styles.marker, { left: m.x * size.w - 11, top: m.y * size.h - 11 }]}>
          <Text style={styles.label}>{m.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  marker: { position: 'absolute', width: 22, height: 22, borderRadius: 11, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
  label: { color: '#000', fontSize: 11, fontWeight: '700' },
});
