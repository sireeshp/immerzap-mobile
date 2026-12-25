/** The server's charts, drawn: lines for trends, bars for per-over values. */
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Polyline, Rect } from 'react-native-svg';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import type { Chart } from './api';

const W = 320;
const H = 150;
const PAD = 8;

/** Charts of other kinds (comparisons, results, zones, wicket events) as plain rows; nothing the server sends is dropped silently. */
function RowsChart({ chart }: { chart: Chart }) {
  const c = chart as Chart & { metrics?: { key?: string; label: string; value?: number; color?: string }[] };
  const rows: [string, string][] = [];
  (chart.data ?? []).forEach(d => {
    const r = d as Record<string, unknown>;
    if (Array.isArray(r.results)) rows.push([String(r.teamId ?? ''), (r.results as string[]).join(' ')]);
    else if (r.zone != null) rows.push([String(r.zone), `${r.percent}%`]);
    else if (r.wicket != null) rows.push([`Wicket ${r.wicket}`, `${r.runs} runs · over ${r.over}`]);
  });
  const metrics = (c.metrics ?? []).filter(m => m.value != null);
  const top = Math.max(1, ...metrics.map(m => Number(m.value)));
  if (!rows.length && !metrics.length) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{chart.title}</Text>
      {metrics.map(m => (
        <View key={m.key ?? m.label} style={{ gap: 4 }}>
          <View style={styles.row}><Text style={styles.rowL}>{m.label}</Text><Text style={styles.rowR}>{m.value}</Text></View>
          <View style={styles.track}><View style={{ width: `${(Number(m.value) / top) * 100}%`, height: 6, borderRadius: 3, backgroundColor: m.color ?? colors.brand }} /></View>
        </View>
      ))}
      {rows.map(([a, b], i) => <View key={i} style={styles.row}><Text style={styles.rowL}>{a}</Text><Text style={styles.rowR}>{b}</Text></View>)}
    </View>
  );
}

const PALETTE = ['#5B8BFF', '#FF3B57', '#00E0C7', '#FFC857'];

export function ChartView({ chart }: { chart: Chart }) {
  if ((chart.type !== 'line' && chart.type !== 'bar') || !chart.data?.length || !chart.series?.length) return <RowsChart chart={chart} />;
  // A series the server gave no colour is told apart from the others by position.
  // Two lines in one colour cannot be told apart, so a repeated or missing colour falls back to the palette.
  const raw = chart.series ?? [];
  const clash = new Set(raw.map(x => x.color)).size < raw.length;
  const series = raw.map((x, i) => ({ ...x, color: clash || !x.color ? PALETTE[i % PALETTE.length] : x.color }));
  const xKey = chart.xAxis?.key ?? Object.keys(chart.data[0]).find(k => !series.some(s => s.key === k)) ?? 'over';
  const values = chart.data.flatMap(d => series.map(s => Number(d[s.key] ?? 0)));
  const max = Math.max(1, ...values);
  const n = Math.max(1, chart.data.length);
  const x = (i: number) => PAD + (n === 1 ? 0 : (i / (n - 1)) * (W - PAD * 2));
  const y = (v: number) => H - PAD - (v / max) * (H - PAD * 2);
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{chart.title}</Text>
      {chart.subtitle ? <Text style={styles.sub}>{chart.subtitle}</Text> : null}
      <View style={styles.legend}>
        {series.map(s => <Text key={s.key} style={[styles.key, { color: s.color ?? colors.brand }]}>● {s.label ?? s.key}</Text>)}
      </View>
      {chart.type === 'bar' ? (
        <View style={styles.bars}>
          {chart.data.map((d, i) => {
            const raw = d[series[0]?.key ?? 'runs'];
            if (raw == null) return null;
            const v = Number(raw);
            const last = i === n - 1;
            return (
              <View key={i} style={styles.barCol}>
                <Text style={styles.barVal}>{v}</Text>
                <View style={[styles.bar, { height: Math.max(3, (v / max) * 96), backgroundColor: d.wickets ? colors.live : last ? '#00E0C7' : series[0]?.color ?? colors.brand }]} />
                <Text style={styles.barX}>{String(d[xKey] ?? '')}</Text>
              </View>
            );
          })}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: spacing.s }}>
          <View style={styles.yAxis}>
            {[max, max / 2, 0].map((t, i) => <Text key={i} style={styles.tick}>{Math.round(t)}</Text>)}
          </View>
          <View style={{ flex: 1 }}>
            <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
              {[0, 0.5, 1].map(f => <Line key={f} x1={PAD} x2={W - PAD} y1={H - PAD - f * (H - PAD * 2)} y2={H - PAD - f * (H - PAD * 2)} stroke={colors.border} strokeWidth={1} />)}
              {series.map(s => (
                <Polyline key={s.key} fill="none" stroke={s.color ?? colors.brand} strokeWidth={2} points={chart.data.flatMap((d, i) => (d[s.key] == null ? [] : [`${x(i)},${y(Number(d[s.key]))}`])).join(' ')} />
              ))}
            </Svg>
            <View style={styles.xAxis}>
              {[0, Math.floor((n - 1) / 2), n - 1].map((i, k) => <Text key={k} style={styles.tick}>{String(chart.data[i]?.[xKey] ?? '')}</Text>)}
            </View>
          </View>
        </View>
      )}
      <Text style={styles.axis}>{chart.type === 'bar' ? (chart.xAxis?.label ?? xKey) : `${chart.xAxis?.label ?? xKey} · ${chart.yAxis?.label ?? ''}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  title: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  sub: { color: colors.textMuted, fontSize: sizes.s },
  legend: { flexDirection: 'row', gap: spacing.l, flexWrap: 'wrap' },
  key: { fontSize: sizes.xs, fontWeight: '700' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.s },
  rowL: { color: colors.textMuted, fontSize: sizes.s },
  rowR: { color: colors.text, fontSize: sizes.s },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 140 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
  bar: { width: '100%', borderRadius: 4 },
  barVal: { color: colors.text, fontSize: sizes.xs, fontWeight: '700' },
  barX: { color: colors.textDim, fontSize: sizes.xs },
  yAxis: { justifyContent: 'space-between', height: H, paddingVertical: 2 },
  xAxis: { flexDirection: 'row', justifyContent: 'space-between' },
  tick: { color: colors.textDim, fontSize: sizes.xs },
  axis: { color: colors.textDim, fontSize: sizes.xs },
});
