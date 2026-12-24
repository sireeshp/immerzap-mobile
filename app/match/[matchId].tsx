/**
 * One match, everything at once. The server lists what the match has (`sections`) and what this person may use
 * (`capabilities`); each becomes a panel. Wide screens spread the panels over three columns (watch · read · pick),
 * a phone stacks them with the picks right after the scoreboard. Nothing here knows which tab opened it.
 */
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '@/api/http';
import { Loading, Muted, Problem, Screen } from '@/components/ui';
import { useMatchExperience, type MatchExperience } from '@/match/api';
import { PickRail } from '@/match/PickRail';
import { Scoreboard } from '@/match/Scoreboard';
import { AskAi } from '@/match/Chat';
import { AtTheCrease, Compare, Charts, MyPicks, Players, Stats, Timeline } from '@/match/Sections';
import { MatchSocial } from '@/match/Social';
import { useMatchStream } from '@/match/stream';
import { VideoPanel } from '@/match/Video';
import { useExperience, type Experience } from '@/play/betMode';
import { useRoomy } from '@/theme/roomy';
import { colors, radius, sizes, spacing } from '@/theme/tokens';

const allowed = (exp: Experience, key: string) => exp.capabilities?.[key] !== false;

function Fresh({ data }: { data: MatchExperience }) {
  const f = data.freshness;
  if (!f) return null;
  return (
    <View style={styles.fresh}>
      <Text style={[styles.pill, { color: f.stale ? colors.warning : colors.betting }]}>● {f.stale ? 'Delayed' : 'Fresh'}</Text>
      <Text style={styles.freshText}>{f.label} · rev {data.revision}</Text>
    </View>
  );
}

/** What each section id shows and which capability it needs; an id this app does not know is left out. */
function panels(data: MatchExperience, exp: Experience) {
  const on = new Set(data.sections.filter(s => s.enabled).map(s => s.id));
  const has = (id: string, cap?: string) => on.has(id) && (!cap || allowed(exp, cap));
  const watch: ReactNode[] = [];
  const read: ReactNode[] = [];
  const side: ReactNode[] = [];
  if (has('overview', 'liveVideo') && data.video?.available) watch.push(<VideoPanel key="video" data={data} />);
  if (on.has('overview')) { watch.push(<Fresh key="fresh" data={data} />, <Scoreboard key="score" data={data} />); }
  if (has('players', 'playerStatistics') || on.has('overview')) watch.push(<AtTheCrease key="crease" data={data} />);
  if (has('timeline')) watch.push(<Timeline key="timeline" data={data} limit={8} />);
  if (has('players', 'playerStatistics')) read.push(<Compare key="cmp" data={data} />);
  if (has('charts', 'interactiveCharts')) read.push(<Charts key="charts" data={data} />);
  if (has('players', 'playerStatistics')) watch.push(<Players key="players" data={data} />);
  if (has('ai', 'aiChat')) read.unshift(<AskAi key="ai" data={data} />);
  if (has('statistics')) side.push(<Stats key="stats" data={data} />);
  return { watch, read, side, history: has('activity') };
}

export default function MatchScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const match = useMatchExperience(matchId);
  const exp = useExperience();
  const { width, gutter } = useRoomy();
  const d = match.data;
  // A match the sports engine does not know is a plain feed match: its own screen.
  const unknown = match.error instanceof ApiError && match.error.status === 404;
  useEffect(() => { if (unknown) router.replace(`/betting/${encodeURIComponent(matchId)}` as Href); }, [unknown, matchId]);
  useMatchStream(matchId, d?.realtime?.url, !!d && d.match.status !== 'finished');
  if (unknown) return null;

  const cols = width >= 1180 ? 3 : width >= 760 ? 2 : 1;
  const p = d ? panels(d, exp) : null;
  const blocked = exp.enabled === false;
  const pick = d ? (
    blocked ? <View style={styles.restricted}><Text style={styles.restrictedText}>{exp.restriction?.message ?? exp.message ?? 'Not available where you are.'}</Text></View>
      : <PickRail data={d} />
  ) : null;
  const history = d && p ? <>{p.history ? <MyPicks data={d} /> : null}<MatchSocial data={d} /></> : null;
  const title = d ? d.match.teams.map(t => t.name).join(' v ') : '';
  const head = d ? (
    <View style={{ gap: 2 }}>
      <Text style={styles.venue}>{[d.match.competition, d.match.venue?.name, d.match.conditions?.weather && `${d.match.conditions.temperatureC}°C, ${d.match.conditions.weather.toLowerCase()}`, d.match.conditions?.pitch].filter(Boolean).join(' · ')}</Text>
      {exp.disclosure ? <Muted>{exp.disclosure.text}</Muted> : null}
    </View>
  ) : null;

  return (
    <Screen title={title} fill>
      <ScrollView contentContainerStyle={{ padding: gutter, paddingBottom: 120 }}>
        {match.isLoading ? <Loading /> : null}
        {match.error && !unknown ? <Problem error={match.error} /> : null}
        {d && p ? (
          cols === 3 ? (
            <View style={styles.cols}>
              <View style={[styles.col, { flex: 1.1 }]}>{head}{p.watch}</View>
              <View style={[styles.col, { flex: 1.2 }]}>{p.read}</View>
              <View style={[styles.col, { width: 380 }]}>{pick}{history}{p.side}</View>
            </View>
          ) : cols === 2 ? (
            <View style={styles.cols}>
              <View style={[styles.col, { flex: 1 }]}>{head}{p.watch}{p.read}</View>
              <View style={[styles.col, { width: 360 }]}>{pick}{history}{p.side}</View>
            </View>
          ) : (
            <View style={styles.col}>{head}{p.watch.slice(0, 3)}{pick}{p.watch.slice(3)}{p.read}{history}{p.side}</View>
          )
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cols: { flexDirection: 'row', gap: spacing.l, alignItems: 'flex-start' },
  col: { gap: spacing.m },
  title: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  venue: { color: colors.textMuted, fontSize: sizes.s },
  fresh: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, flexWrap: 'wrap' },
  pill: { backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, fontSize: sizes.xs, fontWeight: '800', overflow: 'hidden' },
  freshText: { color: colors.textMuted, fontSize: sizes.xs },
  restricted: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l },
  restrictedText: { color: colors.text, fontSize: sizes.m },
});
