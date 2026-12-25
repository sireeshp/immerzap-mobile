/**
 * One match, everything at once. The server lists what the match has (`sections`) and what this person may use
 * (`capabilities`); each becomes a panel. Wide screens spread the panels over three columns (watch · read · pick),
 * a phone stacks them with the picks right after the scoreboard. Nothing here knows which tab opened it.
 */
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '@/api/http';
import { Loading, Muted, Problem, Screen } from '@/components/ui';
import { isOver, useMatchExperience, type MatchExperience } from '@/match/api';
import { PickRail } from '@/match/PickRail';
import { ScoreStrip } from '@/match/ScoreStrip';
import { Scoreboard } from '@/match/Scoreboard';
import { AskAi } from '@/match/Chat';
import { BallCompare, OverByOver, PhaseAnalysis, SeriesLeaders, WinProbability } from '@/match/Live';
import { MatchTabs, registerScroller, type MatchTab } from '@/match/Tabs';
import { ScorecardPanel } from '@/match/Scorecard';
import { AtTheCrease, Compare, Charts, Players, Stats, Timeline } from '@/match/Sections';
import { FinishedHero, MatchWrapup, ResultTab } from '@/match/Result';
import { AnalysisDepth, MatchScenarios, ParallelCard } from '@/match/Games';
import { MarketView } from '@/match/Extras';
import { Together } from '@/match/Together';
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
  const over = isOver(data.match.status);
  // A finished match opens on who won; the live feed label and the crease have nothing left to say.
  if (over) watch.push(<FinishedHero key="hero" data={data} />);
  if (on.has('overview')) { if (!over) watch.push(<Fresh key="fresh" data={data} />); watch.push(<Scoreboard key="score" data={data} />); }
  if (!over && (has('players', 'playerStatistics') || on.has('overview'))) watch.push(<AtTheCrease key="crease" data={data} />);
  if (has('timeline')) watch.push(<Timeline key="timeline" data={data} limit={8} />);
  // Everything below the live score sits behind tabs; a tab with nothing to show is left out.
  const tabs: MatchTab[] = [];
  if (over) tabs.push({ id: 'result', label: 'Match report', nodes: [<ResultTab key="result" data={data} />] });
  if (has('ai', 'aiChat')) tabs.push({ id: 'ai', label: 'Ask AI', nodes: [<AskAi key="ai" data={data} />] });
  if (data.resources.overSummaries) tabs.push({ id: 'overs', label: 'Over by over', nodes: [<OverByOver key="overs" data={data} />] });
  const analysis: ReactNode[] = [];
  if ((data.markets[0]?.selections ?? []).filter(x => x.probability != null).length >= 2) analysis.push(<WinProbability key="win" data={data} />);
  if (data.resources.analysis) analysis.push(<PhaseAnalysis key="analysis" data={data} />);
  if (data.resources.ballComparison && has('charts', 'interactiveCharts')) analysis.push(<BallCompare key="ballcmp" data={data} />);
  if (has('players', 'playerStatistics')) analysis.push(<Compare key="cmp" data={data} />);
  // Charts live with the analysis (the wicket chart is left out: the scorecard lists wickets for each side).
  const isWicket = (c: { chartId: string }) => /wicket/i.test(c.chartId);
  if (has('charts', 'interactiveCharts')) analysis.push(<Charts key="charts" data={data} show={c => !isWicket(c)} />);
  tabs.push({ id: 'analysis', label: 'Analysis', nodes: analysis });
  const stats: ReactNode[] = [];
  if (has('statistics')) stats.push(<Stats key="stats" data={data} />);
  if (data.resources.seriesStats) stats.push(<SeriesLeaders key="series" data={data} />);
  tabs.push({ id: 'stats', label: 'Stats', nodes: stats });
  // A server scorecard replaces the plain player list.
  if (has('players', 'playerStatistics')) tabs.push({ id: 'players', label: 'Players', nodes: [data.resources.scorecard ? <ScorecardPanel key="scorecard" data={data} /> : <Players key="players" data={data} />] });
  return { watch, read, side, tabs, history: has('activity') };
}

/** On a wide screen the match sits in the middle, not against the left edge. */
const MAXW = 1480;

export default function MatchScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const match = useMatchExperience(matchId);
  const exp = useExperience();
  const { width, gutter } = useRoomy();
  const d = match.data;
  // A match the sports engine does not know is a plain feed match: its own screen.
  const unknown = match.error instanceof ApiError && match.error.status === 404;
  useEffect(() => { if (unknown) router.replace(`/betting/${encodeURIComponent(matchId)}` as Href); }, [unknown, matchId]);
  useMatchStream(matchId, d?.realtime?.url, !!d && !isOver(d.match.status));
  // Lets a button deep in the page ("Ask AI about this") bring the tabs to the top.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrolled = useRef(0);
  // The pinned score line only appears once the big score has scrolled out of view.
  const [pinned, setPinned] = useState(false);
  useEffect(() => { registerScroller({ scrollTo: y => scroll.current?.scrollTo({ y, animated: true }), y: () => scrolled.current }); return () => registerScroller(null); }, []);
  if (unknown) return null;

  // Phone: the picks come straight after the score, ahead of video detail, timeline and charts.
  const scoreAt = d ? panels(d, exp).watch.findIndex(n => (n as { key?: string }).key === 'score') : -1;
  const after = scoreAt >= 0 ? scoreAt + 1 : 1;
  const cols = width >= 1180 ? 3 : width >= 760 ? 2 : 1;
  const p = d ? panels(d, exp) : null;
  const blocked = exp.enabled === false;
  const over = !!d && isOver(d.match.status);
  const pick = d ? (
    over ? <><MatchWrapup data={d} />{cols === 1 ? <MatchTabs tabs={panels(d, exp).tabs} /> : null}</>
    : blocked ? <><View style={styles.restricted}><Text style={styles.restrictedText}>{exp.restriction?.message ?? exp.message ?? 'Not available where you are.'}</Text></View>{cols === 1 ? <MatchTabs tabs={panels(d, exp).tabs} /> : null}</>
      : <PickRail data={d} between={cols === 1 ? <MatchTabs tabs={panels(d, exp).tabs} /> : undefined} />
  ) : null;
  // Your picks on this match are the Picked tab beside the markets, so they are not listed a second time here.
  const extras = d ? (
    <>
      <MatchScenarios matchId={d.matchId} on={!blocked} />
      <ParallelCard matchId={d.matchId} on={!blocked && !over} />
      <MarketView matchId={d.matchId} home={d.match.teams[0]?.name ?? 'Home'} away={d.match.teams[1]?.name ?? 'Away'} on={!blocked} />
      <AnalysisDepth matchId={d.matchId} on={!blocked} />
    </>
  ) : null;
  const history = d && p ? <><MatchSocial data={d} />{extras}</> : null;
  const title = d ? d.match.teams.map(t => t.name).join(' v ') : '';
  const head = d ? (
    <View style={{ gap: 2 }}>
      <Text style={styles.venue}>{[d.match.competition, d.match.venue?.name, d.match.conditions?.weather && `${d.match.conditions.temperatureC != null ? `${d.match.conditions.temperatureC}°C, ` : ''}${d.match.conditions.weather.toLowerCase()}`, d.match.conditions?.pitch].filter(Boolean).join(' · ')}</Text>
      {exp.disclosure ? <Muted>{exp.disclosure.text}</Muted> : null}
    </View>
  ) : null;

  return (
    <Screen title={title} fill wide={MAXW}>
      {/* Outside the scroll, so the score is always in view while the rest moves. */}
      {d && pinned ? <ScoreStrip data={d} /> : null}
      <ScrollView ref={scroll} onScroll={e => { const y = e.nativeEvent.contentOffset.y; scrolled.current = y; setPinned(p => (p ? y > 300 : y > 420)); }} scrollEventThrottle={50} style={{ flex: 1 }} contentContainerStyle={{ padding: gutter, paddingBottom: 120, maxWidth: MAXW, width: '100%', alignSelf: 'center' }}>
        {d ? <Together matchId={d.matchId} over={over} /> : null}
        {match.isLoading ? <Loading /> : null}
        {match.error && !unknown ? <Problem error={match.error} /> : null}
        {d && p ? (
          cols === 3 ? (
            <View style={styles.cols}>
              <View style={[styles.col, { flex: 1 }]}>{head}{p.watch}</View>
              {/* The picks are the main thing: the middle of the screen. */}
              <View style={[styles.col, { flex: 1.25 }]}>{pick}{history}</View>
              <View style={[styles.col, { flex: 1 }]}><MatchTabs tabs={p.tabs} /></View>
            </View>
          ) : cols === 2 ? (
            <View style={styles.cols}>
              <View style={[styles.col, { flex: 1 }]}>{head}{p.watch.filter(n => (n as { key?: string }).key !== 'timeline')}<MatchTabs tabs={p.tabs} />{p.watch.filter(n => (n as { key?: string }).key === 'timeline')}</View>
              <View style={[styles.col, { width: 360 }]}>{pick}{history}</View>
            </View>
          ) : (
            <View style={styles.col}>{head}{p.watch.slice(0, after)}{pick}{p.watch.slice(after)}{history}</View>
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
