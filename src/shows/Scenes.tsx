/** Backdrops for flick games, drawn like the real place: a bowling lane with its pins, or a pitch with a goal. */
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';

export function Lane() {
  const pins = [[0, 0], [-9, 11], [9, 11], [-18, 22], [0, 22], [18, 22], [-27, 33], [-9, 33], [9, 33], [27, 33]];
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
      <Rect width={100} height={100} fill="#161018" />
      <Path d="M24 0 H76 L92 100 H8 Z" fill="#c98f4f" />
      {[32, 40, 50, 60, 68].map(x => <Line key={x} x1={x} y1={0} x2={x + (x - 50) * 0.3} y2={100} stroke="#a8743c" strokeWidth={0.4} />)}
      <Path d="M24 0 L8 100" stroke="#3b2a1c" strokeWidth={3} />
      <Path d="M76 0 L92 100" stroke="#3b2a1c" strokeWidth={3} />
      <G transform="translate(50 8) scale(0.5)">
        {pins.map(([x, y], i) => (
          <G key={i} x={x} y={y}>
            <Circle r={4} fill="#fbfbfb" />
            <Rect x={-1.6} y={-5} width={3.2} height={1.2} fill="#d33" />
          </G>
        ))}
      </G>
      {[20, 30, 40, 50, 60, 70, 80].map((x, i) => <Path key={i} d={`M${x - 1} 78 l1 -5 l1 5 z`} fill="#6b4a2a" />)}
    </Svg>
  );
}

export function Pitch() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
      <Rect width={100} height={100} fill="#1c5a2f" />
      {[0, 20, 40, 60, 80].map(y => <Rect key={y} y={y} width={100} height={10} fill="#1f6634" />)}
      <Rect x={20} y={8} width={60} height={34} fill="none" stroke="#fff" strokeWidth={0.6} />
      <Rect x={32} y={8} width={36} height={14} fill="none" stroke="#fff" strokeWidth={0.6} />
      <Rect x={36} y={4} width={28} height={6} fill="#10141b" stroke="#fff" strokeWidth={1} />
      <Circle cx={50} cy={32} r={0.9} fill="#fff" />
    </Svg>
  );
}
