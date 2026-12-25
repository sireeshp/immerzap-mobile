/** A one-line score that stays on screen while the rest of the match scrolls: the score, the overs, the phase of play, and what is needed. */
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { Analysis, MatchExperience } from './api';
import { isInPlay, isOver, useResource } from './api';

/** The phase being played by the batting side, from the server's analysis (Powerplay, Middle overs, Death overs). */
export function currentPhase(a: Analysis | undefined, battingTeamId?: string): { symbol: string; label: string } | null {
  const side = a?.phases?.find(x => x.teamId === battingTeamId) ?? a?.phases?.find(x => x.phases.some(p => !p.complete));
  const cur = side?.phases.find(p => !p.complete);
  if (!cur) return null;
  if (/power/i.test(cur.phase)) return { symbol: 'PP', label: `Powerplay, overs ${cur.fromOver} to ${cur.toOver}` };
  if (/death/i.test(cur.phase)) return { symbol: 'D', label: `Death overs, ${cur.fromOver} to ${cur.toOver}` };
  return null;
}

export function ScoreStrip({ data }: { data: MatchExperience }) {
  const s = data.scoreboard;
  const an = useResource<Analysis>(data.resources.analysis, 'analysis', data.revision).data;
  const team = data.match.teams.find(t => t.teamId === s?.battingTeamId);
  const phase = currentPhase(an, s?.battingTeamId);
  const plain = data as unknown as { scoreboard?: { score?: { home: number; away: number }; clock?: string } };
  const home = data.match.teams.find(t => t.side === 'home');
  const away = data.match.teams.find(t => t.side === 'away');
  const upcoming = !isInPlay(data.match.status) && !isOver(data.match.status);
  let main: string | null = null;
  let detail = '';
  if (s?.runs != null && !upcoming) {
    main = `${team?.shortName ?? ''} ${s.runs}/${s.wickets ?? 0}`.trim();
    detail = s.oversDisplay ? `${s.oversDisplay} ov` : '';
  } else if (plain.scoreboard?.score && !upcoming) {
    main = `${home?.shortName ?? ''} ${plain.scoreboard.score.home} – ${plain.scoreboard.score.away} ${away?.shortName ?? ''}`.trim();
    detail = plain.scoreboard.clock ?? '';
  }
  if (!main) return null;
  return (
    <View style={styles.bar} accessibilityRole="summary" accessibilityLabel={`Score ${main} ${detail}`}>
      <Text style={styles.score}>{main}</Text>
      {detail ? <Text style={styles.over}>{detail}</Text> : null}
      {phase ? <View accessibilityLabel={phase.label} style={styles.chip}><Text style={styles.chipText}>{phase.symbol}</Text></View> : null}
      {s?.summary ? <Text style={styles.need}>{s.summary}</Text> : <View style={{ flex: 1 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.s, paddingHorizontal: spacing.l, paddingVertical: spacing.s + 2, backgroundColor: colors.surfaceHi, borderBottomWidth: 1, borderBottomColor: colors.border },
  score: { color: colors.text, fontSize: sizes.l, ...typography.mono },
  over: { color: colors.textMuted, fontSize: sizes.s, ...typography.mono },
  chip: { minWidth: 24, height: 22, paddingHorizontal: 6, borderRadius: radius.sm, backgroundColor: colors.predict, alignItems: 'center', justifyContent: 'center' },
  chipText: { color: colors.text, fontSize: sizes.xs, fontWeight: '800' },
  need: { flexGrow: 1, flexBasis: 160, color: colors.textMuted, fontSize: sizes.xs, textAlign: 'right' },
});
