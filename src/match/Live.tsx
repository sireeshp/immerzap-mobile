/** Live cricket reads from the server: same-ball comparison, phase analysis and series leaders. Each shows only when the server lists it. */
import { StyleSheet, Text, View } from 'react-native';
import { Loading, Windowed } from '@/components/ui';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { askAbout } from './Chat';
import { ChartView } from './Charts';
import type { Analysis, BallComparison, Chart, MatchExperience, OverSummaries, SeriesStats } from './api';
import { useResource } from './api';
import { tr } from '@/i18n/tr';

const words = (k: string) => k.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').toLowerCase();
const SIDE = { home: '#5B8BFF', away: '#FF3B57' };

function Now({ now }: { now?: { text?: string } }) {
  return now?.text ? <Text style={styles.now}>{now.text}</Text> : null;
}

export function BallCompare({ data }: { data: MatchExperience }) {
  const q = useResource<BallComparison>(data.resources.ballComparison, 'ballcmp', data.revision);
  if (!data.resources.ballComparison) return null;
  if (q.isLoading) return <View style={styles.card}><Loading /></View>;
  const d = q.data;
  if (!d?.series?.length) return null;
  const [a, b] = [d.sides.find(s => s.side === 'home'), d.sides.find(s => s.side === 'away')];
  // Two lines must look different: when the server sends the same colour (or none) for both sides, use the fixed pair.
  const same = !a?.color || !b?.color || a.color.toLowerCase() === b.color.toLowerCase();
  const [ca, cb] = same ? [SIDE.home, SIDE.away] : [a!.color!, b!.color!];
  // One point per legal ball for each side; a side that has not reached that ball yet leaves a gap.
  const chart = {
    chartId: 'ball_comparison', type: 'line', title: 'Same ball, side by side',
    subtitle: d.target ? `Runs at each ball. Target ${d.target}.` : 'Runs at each ball of the innings.',
    xAxis: { key: 'over', label: 'Overs' }, yAxis: { label: 'Runs' },
    series: [{ key: 'home', label: a?.name ?? 'Home', color: ca }, { key: 'away', label: b?.name ?? 'Away', color: cb }],
    data: d.series.map(p => ({ over: p.over, home: p.home?.runs ?? (null as unknown as number), away: p.away?.runs ?? (null as unknown as number) })),
  } as Chart;
  return (
    <View style={styles.card}>
      <ChartView chart={chart} />
      <Now now={d.now} />
      {d.now?.difference != null ? <Text style={styles.muted}>{d.now.difference === 0 ? 'Level at this ball.' : `${Math.abs(d.now.difference)} runs ${d.now.difference > 0 ? 'ahead' : 'behind'} at this ball.`}</Text> : null}
    </View>
  );
}

export function PhaseAnalysis({ data }: { data: MatchExperience }) {
  const q = useResource<Analysis>(data.resources.analysis, 'analysis', data.revision);
  if (!data.resources.analysis) return null;
  if (q.isLoading) return <View style={styles.card}><Loading /></View>;
  const a = q.data;
  if (!a) return null;
  const nums = (o?: Record<string, unknown> | null) => Object.entries(o ?? {}).filter(([, v]) => typeof v === 'number').map(([k, v]) => `${words(k)} ${v}`).join(' · ');
  const proj = a.projection;
  return (
    <View style={styles.card}>
      <Text style={styles.h}>{tr('Match analysis')}</Text>
      <Now now={a.now} />
      {proj?.runs != null ? (
        <View style={styles.proj}>
          <Text style={styles.muted}>{tr('Projected total')}</Text>
          <Text style={styles.big}>{proj.runs}</Text>
          <Text style={styles.muted}>{proj.low != null && proj.high != null ? `Likely ${proj.low}–${proj.high}` : ''}{proj.atCurrentRate != null && proj.low == null ? `${proj.atCurrentRate} at the current rate` : ''}</Text>
        </View>
      ) : null}
      {a.phases?.length ? (
        <View style={{ gap: spacing.s }}>
          <View style={styles.tr}><Text style={[styles.muted, { flex: 1.2 }]}>{tr('Phase')}</Text>{a.phases.map(s => <Text key={s.teamId} style={[styles.th, { color: SIDE[s.side as 'home' | 'away'] ?? colors.text }]}>{s.name}</Text>)}</View>
          {/* The server names the phases (Powerplay and Death overs in limited-overs, New ball and Second new ball in Tests). */}
          {[...new Set(a.phases.flatMap(s => s.phases.map(p => p.phase)))].map(ph => (
            <View key={ph} style={styles.tr}>
              <Text style={[styles.name, { flex: 1.2 }]}>{ph}</Text>
              {a.phases!.map(s => {
                const x = s.phases.find(p => p.phase === ph);
                return <Text key={s.teamId} style={styles.cell}>{x ? `${x.runs}/${x.wickets}${x.complete ? "" : "*"} · RR ${x.runRate}` : '–'}</Text>;
              })}
            </View>
          ))}
          <Text style={styles.muted}>{tr('* still in progress')}</Text>
        </View>
      ) : null}
      {a.partnership && nums(a.partnership) ? <Text style={styles.muted}>{tr('Partnership:')} {nums(a.partnership)}</Text> : null}
      {a.lastFiveOvers && nums(a.lastFiveOvers) ? <Text style={styles.muted}>{tr('Last five overs:')} {nums(a.lastFiveOvers)}</Text> : null}
      {a.insights?.map((t, i) => <Text key={i} style={styles.insight}>• {t}</Text>)}
      <Text style={styles.link} accessibilityRole="button" onPress={() => askAbout('Explain the match analysis so far')}>{tr('Ask AI about this')}</Text>
    </View>
  );
}

const SIDES = ['#5B8BFF', '#FF3B57', '#00E0C7', '#FFC857'];

/** The chance of each result from the main market's own probabilities (not a pick, so it lives with the analysis). */
export function WinProbability({ data }: { data: MatchExperience }) {
  // The winner market, with the Draw when the server offers one (Tests), so each result has its own part of the bar.
  const main = data.markets.find(m => /win/i.test(`${(m as { marketType?: string }).marketType ?? ''} ${m.name}`) && m.selections.some(x => x.probability != null)) ?? data.markets[0];
  const sel = (main?.selections ?? []).filter(x => x.probability != null);
  const tone = (x: { label: string }, i: number) => (/^draw$/i.test(x.label) ? '#8A93A6' : SIDES[i % SIDES.length]);
  if (sel.length < 2) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.h}>{tr('Live Win Probability')}</Text>
      {/* A side at 1-2% is too thin to see as a bar segment: the favourite fills the bar and that side is a small dot with its value. */}
      <View style={styles.winRow}>
        <View style={styles.winBar}>
          {sel.map((x, i) => (x.probability! < 0.03 ? null : <View key={`${x.selectionId ?? x.label}-${i}`} style={{ flex: x.probability!, backgroundColor: tone(x, i) }} />))}
        </View>
        {sel.map((x, i) => (x.probability! < 0.03 ? (
          <View key={`${x.selectionId ?? x.label}-${i}`} style={styles.winTiny}>
            <View style={[styles.winDotBig, { backgroundColor: tone(x, i) }]} />
            <Text style={styles.winTinyText}>{Math.max(1, Math.round(x.probability! * 100))}%</Text>
          </View>
        ) : null))}
      </View>
      <View style={styles.winLegend}>
        {sel.map((x, i) => (
          <View key={`${x.selectionId ?? x.label}-${i}`} style={styles.winItem}>
            <View style={[styles.winDot, { backgroundColor: tone(x, i) }]} />
            <Text style={styles.winText}>{x.label} <Text style={styles.winPct}>{Math.round(x.probability! * 100)}%</Text></Text>
          </View>
        ))}
      </View>
      {data.match.viewers ? <Text style={styles.winText}><Text style={styles.winPct}>{data.match.viewers.toLocaleString()}</Text> {tr('watching')}</Text> : null}
    </View>
  );
}

export function OverByOver({ data }: { data: MatchExperience }) {
  const q = useResource<OverSummaries>(data.resources.overSummaries, 'overs', data.revision);
  if (!data.resources.overSummaries) return null;
  if (q.isLoading) return <View style={styles.card}><Loading /></View>;
  const list = q.data?.overs ?? [];
  if (!list.length) return null;
  const team = (id?: string) => data.match.teams.find(t => t.teamId === id)?.shortName;
  return (
    <View style={styles.card}>
      <Text style={styles.h}>{tr('Over by over')}</Text>
      <Windowed items={list} step={12} noun="overs" render={o => (
        <View key={`${o.inningsNo ?? 0}-${o.over}`} style={styles.over}>
          <View style={styles.ovHead}>
            <Text style={styles.ovTitle}>{tr('Over')} {o.over}{o.inProgress ? <Text style={styles.ovLive}>  {tr('IN PROGRESS')}</Text> : null}</Text>
            {o.score ? <Text style={styles.ovScore}>{o.score}</Text> : null}
          </View>
          <Text style={styles.muted}>{[o.teamName ?? team(o.teamId), o.runs != null ? `${o.runs} ${o.runs === 1 ? 'run' : 'runs'}` : '', o.wickets ? `${o.wickets} ${o.wickets === 1 ? 'wicket' : 'wickets'}` : '', o.phase].filter(Boolean).join(' · ')}</Text>
          {o.tokens?.length ? (
            <View style={styles.balls}>
              {o.tokens.map((t, i) => <View key={i} style={[styles.ball, (t === '4' || t === '6') && { borderColor: t === '6' ? '#31C48D' : colors.brand }, t === 'W' && { backgroundColor: colors.live, borderColor: colors.live }]}><Text style={styles.ballText}>{t}</Text></View>)}
            </View>
          ) : null}
          {o.summary ? <Text style={styles.now}>{o.summary}</Text> : null}
          {o.highlights?.map((h, i) => <Text key={i} style={styles.insight}>• {h}</Text>)}
        </View>
      )} />
      {q.data?.source ? <Text style={styles.muted}>{tr('Source:')} {q.data.source}</Text> : null}
    </View>
  );
}

const LEADERS: [string, string][] = [['mostRuns', 'Most runs'], ['bestStrikeRate', 'Best strike rate'], ['mostWickets', 'Most wickets'], ['bestEconomy', 'Best economy']];

export function SeriesLeaders({ data }: { data: MatchExperience }) {
  const q = useResource<SeriesStats>(data.resources.seriesStats, 'series', data.revision);
  if (!data.resources.seriesStats) return null;
  if (q.isLoading) return <View style={styles.card}><Loading /></View>;
  const s = q.data;
  const groups = LEADERS.filter(([k]) => s?.leaders?.[k]?.length);
  if (!s || (!groups.length && !s.teamForm?.length)) return null;
  const figure = (k: string, p: NonNullable<SeriesStats['leaders']>[string][number]) =>
    k === 'mostRuns' ? `${p.runs} runs` : k === 'bestStrikeRate' ? `SR ${p.strikeRate}` : k === 'mostWickets' ? `${p.wickets} wkts` : `econ ${p.economy}`;
  return (
    <View style={styles.card}>
      <Text style={styles.h}>{tr('This series')}</Text>
      {s.matches != null ? <Text style={styles.muted}>{tr('After')} {s.matches} {s.matches === 1 ? 'match' : 'matches'}{s.series ? ` · ${s.series}` : ''}</Text> : null}
      {groups.map(([k, label]) => (
        <View key={k} style={{ gap: 2 }}>
          <Text style={styles.sub}>{label}</Text>
          {s.leaders![k]!.slice(0, 5).map((p, i) => (
            <View key={p.playerId} style={styles.tr}>
              <Text style={[styles.name, { flex: 1 }]}>{i + 1}. {p.displayName}</Text>
              <Text style={styles.cell}>{figure(k, p)}{p.matches != null ? ` · ${p.matches} m` : ''}</Text>
            </View>
          ))}
        </View>
      ))}
      {s.teamForm?.map(t => <View key={t.teamId} style={styles.tr}><Text style={[styles.name, { flex: 1 }]}>{t.name}</Text><Text style={styles.cell}>{t.results.join(' ')}</Text></View>)}
    </View>
  );
}

const styles = StyleSheet.create({
  winRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  winBar: { flex: 1, flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', gap: 2 },
  winTiny: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  winDotBig: { width: 12, height: 12, borderRadius: 6 },
  winTinyText: { color: colors.text, fontSize: sizes.xs, ...typography.mono },
  winLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.l },
  winItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  winDot: { width: 10, height: 10, borderRadius: 5 },
  winText: { color: colors.textMuted, fontSize: sizes.s },
  winPct: { color: colors.text, ...typography.mono },
  ovHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.m },
  ovTitle: { color: colors.text, fontSize: sizes.l, fontWeight: '800', flexShrink: 1 },
  ovLive: { color: colors.live, fontSize: sizes.xs, fontWeight: '800' },
  ovScore: { color: colors.text, fontSize: sizes.l, ...typography.mono, flexShrink: 0 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  h: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  sub: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: sizes.s },
  now: { color: colors.text, fontSize: sizes.m },
  big: { color: colors.text, fontSize: 40, ...typography.mono },
  proj: { padding: spacing.m, borderRadius: radius.md, backgroundColor: colors.ink, borderWidth: 1, borderColor: colors.border, gap: 2 },
  tr: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  th: { flex: 1, fontSize: sizes.xs, fontWeight: '700', textAlign: 'right' },
  name: { color: colors.text, fontSize: sizes.s, fontWeight: '600' },
  cell: { flex: 1, color: colors.text, fontSize: sizes.s, textAlign: 'right', ...typography.mono },
  balls: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  ball: { minWidth: 30, height: 30, paddingHorizontal: 4, borderRadius: 15, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  ballText: { color: colors.text, fontSize: sizes.xs, fontWeight: '700' },
  over: { gap: 4, paddingTop: spacing.s, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  insight: { color: colors.text, fontSize: sizes.s },
  link: { color: '#A56BFF', fontSize: sizes.s, fontWeight: '700' },
});
