/** The full scorecard: batters in batting order with how they got out, extras, total, fall of wickets and bowling figures. */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Loading } from '@/components/ui';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { MatchExperience, Scorecard as Card, ScorecardInnings } from './api';
import { useResource } from './api';
import { tr } from '@/i18n/tr';

const num = (n: number | undefined, d = 0) => (n == null ? '–' : d ? n.toFixed(d) : String(n));

function Cells({ cols, bold }: { cols: string[]; bold?: boolean }) {
  return <>{cols.map((c, i) => <Text key={i} style={[styles.cell, bold && styles.head]}>{c}</Text>)}</>;
}

function InningsView({ inn, teamName }: { inn: ScorecardInnings; teamName: string }) {
  const ex = inn.extras;
  const exWords = ex ? [['W', ex.wides], ['NB', ex.noBalls], ['B', ex.byes], ['LB', ex.legByes], ['P', ex.penalty]].filter(([, v]) => (v as number) > 0).map(([k, v]) => `${k} ${v}`).join(', ') : '';
  return (
    <View style={{ gap: spacing.m }}>
      <View style={styles.row}><Text style={[styles.headName]}>{tr('Batting')}</Text><Cells bold cols={['R', 'B', '4s', '6s', 'SR']} /></View>
      {(inn.batting ?? []).filter(b => b.status !== 'dnb').map(b => (
        <View key={b.playerId} style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, b.isStriker && { color: '#00E0C7' }]}>{b.displayName}{b.isCaptain ? ' (C)' : ''}{b.isKeeper ? ' (Wk)' : ''}{b.isStriker ? ' *' : ''}</Text>
            <Text style={styles.how}>{b.status === 'batting' ? 'batting' : b.status === 'not_out' ? 'not out' : b.dismissal ?? ''}</Text>
          </View>
          <Cells cols={[num(b.runs), num(b.balls), num(b.fours), num(b.sixes), num(b.strikeRate, 2)]} />
        </View>
      ))}
      {ex ? <View style={styles.row}><Text style={[styles.name, { flex: 1 }]}>{tr('Extras')}</Text><Text style={styles.how}>{ex.total ?? 0}{exWords ? `  (${exWords})` : ''}</Text></View> : null}
      <View style={styles.row}><Text style={[styles.name, { flex: 1 }]}>{tr('Total')}</Text><Text style={styles.name}>{inn.runs}/{inn.wickets} · {inn.oversDisplay} {tr('ov')}{inn.runRate != null ? ` · RR ${inn.runRate.toFixed(2)}` : ''}</Text></View>
      {inn.yetToBat?.length ? <View style={{ gap: 2 }}><Text style={styles.headName}>{tr('Yet to bat')}</Text><Text style={styles.how}>{inn.yetToBat.map(y => y.displayName).join(' · ')}</Text></View> : null}
      {inn.fallOfWickets?.length ? (
        <View style={{ gap: 2 }}>
          <Text style={styles.headName}>{tr('Fall of wickets')}</Text>
          <Text style={styles.how}>{inn.fallOfWickets.map(f => `${f.runs}/${f.wicket}${f.displayName ? ` (${f.displayName}${f.oversDisplay ? `, ${f.oversDisplay} ov` : ''})` : ''}`).join(' · ')}</Text>
        </View>
      ) : null}
      {inn.bowling?.length ? (
        <>
          <View style={styles.row}><Text style={styles.headName}>{tr('Bowling')}</Text><Cells bold cols={['O', 'M', 'R', 'W', 'Econ']} /></View>
          {inn.bowling.map(b => (
            <View key={b.playerId} style={styles.row}><Text style={[styles.name, { flex: 1 }]}>{b.displayName}</Text><Cells cols={[b.oversDisplay ?? '–', num(b.maidens), num(b.runs), num(b.wickets), num(b.economy, 2)]} /></View>
          ))}
        </>
      ) : null}
      <Text style={styles.how}>{teamName}</Text>
    </View>
  );
}

/** Shows nothing until the server lists a `scorecard` resource, so any sport without one keeps its own sections. */
export function ScorecardPanel({ data }: { data: MatchExperience }) {
  const q = useResource<Card>(data.resources.scorecard, 'scorecard', data.revision);
  const [pick, setI] = useState<number | null>(null);
  if (!data.resources.scorecard) return null;
  if (q.isLoading) return <View style={styles.card}><Loading /></View>;
  const list = q.data?.innings ?? [];
  if (!list.length) return null;
  const teamName = (id: string) => data.match.teams.find(t => t.teamId === id)?.name ?? id;
  // Opens on the innings being played now.
  const live = Math.max(0, list.findIndex(x => x.isCurrent));
  const i = Math.min(pick ?? live, list.length - 1);
  const cur = list[i]!;
  const where = typeof q.data?.venue === 'string' ? q.data.venue : q.data?.venue?.name ?? '';
  const toss = q.data?.toss?.winnerTeamId ? `Toss: ${teamName(q.data.toss.winnerTeamId)} chose to ${q.data.toss.decision ?? ''}` : '';
  const foot = [toss, where, q.data?.result, q.data?.source ? `Source: ${q.data.source}` : ''].filter(Boolean).join(' · ');
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{tr('Scorecard')}</Text>
      <View style={{ flexDirection: 'row', gap: spacing.s, flexWrap: 'wrap' }}>
        {list.map((x, n) => (
          <Pressable key={x.inningsNo} accessibilityRole="button" onPress={() => setI(n)} style={[styles.tab, n === i && styles.tabOn]}>
            <Text style={styles.tabText}>{x.teamName ?? teamName(x.teamId)} {x.runs}/{x.wickets}</Text>
          </Pressable>
        ))}
      </View>
      <InningsView inn={cur} teamName={foot} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.m },
  title: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  tab: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.m, paddingVertical: 6, backgroundColor: colors.ink },
  tabOn: { borderColor: colors.brand, backgroundColor: `${colors.brand}22` },
  tabText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, paddingBottom: 6 },
  headName: { flex: 1, color: colors.textMuted, fontSize: sizes.s },
  head: { color: colors.textMuted },
  name: { color: colors.text, fontSize: sizes.m, fontWeight: '600' },
  how: { color: colors.textMuted, fontSize: sizes.s },
  cell: { width: 46, textAlign: 'right', color: colors.text, fontSize: sizes.s, ...typography.mono },
});
