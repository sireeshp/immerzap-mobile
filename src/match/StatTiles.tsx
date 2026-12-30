/** Three numbers at the top of Stats: how fast they are scoring, the last five overs, and the pair at the crease. */
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { Analysis, MatchExperience } from './api';
import { useResource } from './api';

const pick = (o: Record<string, unknown> | null | undefined, ...keys: string[]) => {
  for (const k of keys) if (typeof o?.[k] === 'number') return o[k] as number;
  return undefined;
};

export function StatTiles({ data }: { data: MatchExperience }) {
  const q = useResource<Analysis>(data.resources.analysis, 'analysis', data.revision);
  const s = data.scoreboard;
  const a = q.data;
  const rr = s?.currentRunRate;
  const l5 = a?.lastFiveOvers, l5runs = pick(l5, 'runs'), l5wk = pick(l5, 'wickets', 'wkts', 'wicketsLost');
  const pr = s?.partnership ?? undefined;
  const prRuns = pr?.runs ?? pick(a?.partnership, 'runs'), prBalls = pr?.balls ?? pick(a?.partnership, 'balls');
  const tiles = [
    rr != null ? { label: tr('Run rate'), value: rr.toFixed(2), note: '' } : null,
    l5runs != null ? { label: tr('Last 5 overs'), value: String(l5runs), note: l5wk != null ? `${l5wk} ${tr('wkts')}` : '' } : null,
    prRuns != null ? { label: tr('Partnership'), value: String(prRuns), note: prBalls != null ? `${prBalls} ${tr('balls')}` : '' } : null,
  ].filter(Boolean) as { label: string; value: string; note: string }[];
  if (!tiles.length) return null;
  return (
    <View style={st.row}>
      {tiles.map(t => (
        <View key={t.label} style={st.tile}>
          <Text style={st.label}>{t.label}</Text>
          <View style={st.line}><Text style={st.value}>{t.value}</Text>{t.note ? <Text style={st.note}>{t.note}</Text> : null}</View>
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  tile: { flexGrow: 1, flexBasis: 140, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: 4 },
  label: { color: colors.textMuted, fontSize: sizes.s },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.s },
  value: { color: colors.text, fontSize: sizes.xl, ...typography.mono },
  note: { color: colors.textMuted, fontSize: sizes.s },
});
