/**
 * One match, everything at once. The server lists what the match has (`sections`) and what this person may use
 * (`capabilities`); each becomes a panel. Wide screens spread the panels over three columns (watch · read · pick),
 * a phone stacks them with the picks right after the scoreboard. Nothing here knows which tab opened it.
 */
import { LiveActions } from '@/live/LiveActions';
import { OfferSlot } from '@/offers/OfferSlot';
import { forgetContinue, noteContinue } from '@/continue/store';
import { FeatureUpgrade } from '@/components/UpgradeCard';
import { MatchSheetHost, showInSheet } from '@/match/MatchSheet';
import { MatchTop10 } from '@/match/Top10';
import { MatchActions } from '@/match/Actions';
import { MatchMerch } from '@/match/Merch';
import { useGate, featureForPath } from '@/api/gate';
import { TeamsTab } from '@/match/Esports';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiError } from '@/api/http';
import { Loading, Muted, Problem, Screen } from '@/components/ui';
import { isOver, useMatchExperience, type MatchExperience } from '@/match/api';
import { PickRail } from '@/match/PickRail';
import { ScoreStrip } from '@/match/ScoreStrip';
import { Scoreboard } from '@/match/Scoreboard';
import { AnalystCards, AskAi, askAbout } from '@/match/Chat';
import { useCan } from '@/predict/api';
import { useSession } from '@/state/session';
import { BallCompare, OverByOver, PhaseAnalysis, SeriesLeaders, WinProbability } from '@/match/Live';
import { MatchTabs, registerScroller, showTab, type MatchTab } from '@/match/Tabs';
import { ScorecardPanel } from '@/match/Scorecard';
import { AtTheCrease, Compare, Charts, Players, Stats, Timeline } from '@/match/Sections';
import { FinishedHero, MatchWrapup, ResultTab } from '@/match/Result';
import { AnalysisDepth, MatchScenarios, ParallelCard } from '@/match/Games';
import { MarketView } from '@/match/Extras';
import { Together } from '@/match/Together';
import { FanWall } from '@/match/Wall';
import { PlayTab } from '@/match/Play';
import { BreakBanner, MatchAd, MatchStreams } from '@/match/Around';
import { AnalystPicks, BillboardTicker, CrowdBar, TvDelay, useDelayedScore } from '@/match/Crowd';
import { MatchCommunity, MatchFriends, MatchStanding } from '@/match/Social';
import { useMatchStream } from '@/match/stream';
import { useMatchAudience } from '@/watch/audience';
import { VideoPanel } from '@/match/Video';
import { useExperience, type Experience } from '@/play/betMode';
import { useRoomy } from '@/theme/roomy';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

const allowed = (exp: Experience, key: string) => exp.capabilities?.[key] !== false;

function Fresh({ data }: { data: MatchExperience }) {
  const f = data.freshness;
  if (!f) return null;
  return (
    <View style={styles.fresh}>
      <Text style={[styles.pill, { color: f.stale ? colors.warning : colors.betting }]}>● {f.stale ? 'Delayed' : 'Fresh'}</Text>
      <Text style={styles.freshText}>{f.label} {tr('· rev')} {data.revision}</Text>
    </View>
  );
}

/** What each section id shows and which capability it needs; an id this app does not know is left out. */
function panels(data: MatchExperience, exp: Experience, tv: { wait: number; set: (n: number) => void }) {
  const on = new Set(data.sections.filter(s => s.enabled).map(s => s.id));
  const has = (id: string, cap?: string) => on.has(id) && (!cap || allowed(exp, cap));
  // Over-by-over, ball comparison and the crease are cricket; the server lists them for every sport, so the sport decides here.
  // The server's per-sport layout when it sends one (cricket, football, esports and so on); `sport` alone is the fallback.
  const layout = data.experience.layout?.tabs?.length ? data.experience.layout : undefined;
  const cricket = layout ? layout.family === 'cricket' : data.match.sport === 'cricket';
  // The batter-v-bowler card is drawn only where the server says the sport has one.
  const matchupOn = layout ? !!layout.matchup?.enabled : cricket;
  const watch: ReactNode[] = [];
  const read: ReactNode[] = [];
  const side: ReactNode[] = [];
  if (has('overview', 'liveVideo') && data.video?.available) watch.push(<VideoPanel key="video" data={data} />);
  const over = isOver(data.match.status);
  // A finished match opens on who won; the live feed label and the crease have nothing left to say.
  if (over) watch.push(<FinishedHero key="hero" data={data} />);
  if (on.has('overview')) { if (!over) watch.push(<Fresh key="fresh" data={data} />); watch.push(<Scoreboard key="score" data={data} />); watch.push(<BreakBanner key="break" data={data} />);
    if (!over) { watch.push(<BillboardTicker key="billboard" matchId={data.matchId} on />); watch.push(<TvDelay key="tv" data={data} value={tv.wait} onChange={tv.set} />); } watch.push(<MatchAd key="ad-score" data={data} slot="below_scoreboard" />); }
  // An esports match with a broadcast leads with the player; everywhere else the streams sit under the score.
  const esports = data.experience.layout?.family === 'esports' || data.match.sport === 'generic';
  if (esports) watch.unshift(<MatchStreams key="streams" data={data} first />); else watch.push(<MatchStreams key="streams" data={data} />);
  if (matchupOn && !over && (has('players', 'playerStatistics') || on.has('overview'))) watch.push(<AtTheCrease key="crease" data={data} />);
  // Everything below the live score sits behind four tabs; the Stats & AI tab has its own pills, and a pill with nothing to show is left out.
  const isWicket = (c: { chartId: string }) => /wicket/i.test(c.chartId);
  const winProb = (data.markets[0]?.selections ?? []).filter(x => x.probability != null).length >= 2;
  const maps = (data.esports ?? data.experience.esports)?.games?.length ? [<MapsTab key="maps" data={data} />] : [];
  // What each server tab id draws, and which pill it joins.
  const draw: Record<string, { pill: string; nodes: () => ReactNode[] }> = {
    overs: { pill: 'overs', nodes: () => (cricket && data.resources.overSummaries ? [<OverByOver key="overs" data={data} />] : []) },
    maps: { pill: 'overs', nodes: () => maps },
    teams: { pill: 'teams', nodes: () => [<TeamsTab key="teams" matchId={data.matchId} />] },
    analysis: { pill: 'analysis', nodes: () => [
      ...(winProb ? [<WinProbability key="win" data={data} />] : []),
      ...(data.resources.analysis ? [<PhaseAnalysis key="analysis" data={data} />] : []),
    ] },
    statistics: { pill: 'stats', nodes: () => (has('statistics') ? [<Stats key="stats" data={data} />] : []) },
    scorecard: { pill: 'stats', nodes: () => (data.resources.scorecard ? [<ScorecardPanel key="scorecard" data={data} />] : []) },
    charts: { pill: 'stats', nodes: () => (has('charts', 'interactiveCharts') ? [<Charts key="charts" data={data} show={c => !isWicket(c)} />] : []) },
    series: { pill: 'stats', nodes: () => (data.resources.seriesStats ? [<SeriesLeaders key="series" data={data} />] : []) },
    comparison: { pill: 'stats', nodes: () => (cricket && data.resources.ballComparison && has('charts', 'interactiveCharts') ? [<BallCompare key="ballcmp" data={data} />] : []) },
    players: { pill: 'players', nodes: () => (has('players', 'playerStatistics') ? [<Players key="players" data={data} />, <Compare key="cmp" data={data} />] : []) },
  };
  draw.lineups = draw.players!; draw.boxscore = draw.players!;
  const ids = layout ? [...layout.tabs].sort((x, y) => (x.order ?? 0) - (y.order ?? 0)) : ['overs', 'analysis', 'statistics', 'scorecard', 'charts', 'series', 'comparison', 'players'].map(id => ({ id, label: '' }));
  const pills = new Map<string, MatchTab>();
  const names: Record<string, string> = { overs: cricket ? 'Over by over' : 'Play by play', analysis: 'Analysis', stats: 'Stats', players: 'Players', teams: 'Teams' };
  for (const t of ids) {
    const d = draw[t.id];
    if (!d) continue;
    const nodes = d.nodes();
    if (!nodes.length) continue;
    const have = pills.get(d.pill);
    if (have) have.nodes.push(...nodes);
    // The pill takes the server's word for what it is called (Over by over, Maps, Box score).
    else pills.set(d.pill, { id: d.pill, label: t.label || names[d.pill]!, nodes: [...nodes] });
  }
  const tabs: MatchTab[] = [];
  if (over) tabs.push({ id: 'result', label: 'Match report', nodes: [<ResultTab key="result" data={data} />] });
  tabs.push(...['overs', 'analysis', 'stats', 'players', 'teams'].flatMap(k => (pills.has(k) ? [pills.get(k)!] : [])));
  return { watch, read, side, tabs, history: has('activity'), aiOn: has('ai', 'aiChat'), timelineOn: has('timeline'), flashOn: (layout ? layout.flash?.enabled !== false : true) && data.openSelectionCount !== 0 };
}

/** Esports: the maps of the series, in order, with who took each. */
function MapsTab({ data }: { data: MatchExperience }) {
  const e = data.esports ?? data.experience.esports;
  if (!e?.games?.length) return null;
  const name = (side?: 'home' | 'away' | null) => (side ? data.match.teams.find(t => t.side === side)?.name : undefined);
  return (
    <View style={styles.maps}>
      <Text style={styles.mapsTitle}>{e.bestOf ? `Best of ${e.bestOf}` : 'Maps'}{e.score ? ` · ${e.score.home ?? 0} – ${e.score.away ?? 0}` : ''}</Text>
      {e.games.map(g => (
        <View key={g.position} style={styles.mapRow}>
          <Text style={styles.mapName}>{g.label}</Text>
          <Text style={styles.mapState}>{g.winner ? `${g.winnerName ?? name(g.winner)} won${g.lengthSec ? ` · ${Math.round(g.lengthSec / 60)} min` : ''}` : (g.status ?? 'to play').replace(/_/g, ' ')}</Text>
        </View>
      ))}
    </View>
  );
}

/** The bar pinned to the foot of the match: a question for the analyst, and a challenge for a friend. */
function AskBar({ matchId }: { matchId: string }) {
  const [q, setQ] = useState('');
  const { signedIn } = useSession();
  const challenge = useCan('challengeFriends');
  const send = () => { const t = q.trim(); if (t) { askAbout(t); setQ(''); } };
  return (
    <View style={styles.bar}>
      <TextInput accessibilityLabel={tr('Ask AI about this match')} placeholder={tr('Ask AI about this match…')} placeholderTextColor={colors.textMuted} value={q} onChangeText={setQ} onSubmitEditing={send} returnKeyType="send" maxLength={300} style={styles.barInput} />
      <Pressable accessibilityRole="button" accessibilityLabel={tr('Send question')} disabled={!q.trim()} onPress={send} style={[styles.barBtn, !q.trim() && { opacity: 0.5 }]}><Text style={styles.fabText}>{tr('Ask')}</Text></Pressable>
      {challenge && signedIn ? (
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Create a challenge')} onPress={() => { const to = `/predict/create?matchId=${encodeURIComponent(matchId)}`; if (!showInSheet(to)) router.push(to as Href); }} style={[styles.barBtn, styles.barAlt]}><Text style={styles.barAltText}>{tr('Challenge')}</Text></Pressable>
      ) : null}
    </View>
  );
}

/** On a wide screen the match sits in the middle, not against the left edge. */
const MAXW = 1480;

/** Where a Test match is ("1st innings · Day 1 · Session 1", "Tea break"), when the server says. */
const phaseLabel = (d: unknown) => { const x = d as { phase?: { label?: string }; match?: { phase?: { label?: string } } }; return x.phase?.label ?? x.match?.phase?.label; };

export default function MatchScreen() {
  const { matchId, tab: wantTab } = useLocalSearchParams<{ matchId: string; tab?: string }>();
  const match = useMatchExperience(matchId);
  const exp = useExperience();
  const { width, gutter } = useRoomy();
  // "Match your TV": how far behind live this person's screen is. The score line follows it; prices and lock times never do.
  const [delay, setDelay] = useState<number | undefined>(undefined);
  const live = match.data;
  const wait = delay ?? live?.video?.companion?.delay?.currentSec ?? 0;
  const d = useDelayedScore(live, wait);
  // A match the sports engine does not know is a plain feed match: its own screen.
  const unknown = match.error instanceof ApiError && match.error.status === 404;
  useEffect(() => { if (unknown) router.replace(`/betting/${encodeURIComponent(matchId)}` as Href); }, [unknown, matchId]);
  // Home's Continue row: a match that is on or coming, until it is over.
  useEffect(() => {
    if (!live) return;
    const t = live.match.teams;
    const id = live.matchId;
    if (isOver(live.match.status)) { forgetContinue('match', id); return; }
    noteContinue({ kind: 'match', id, title: t.length >= 2 ? `${t[0]!.name} v ${t[1]!.name}` : live.match.title, sub: [live.match.status === 'live' ? 'Live' : undefined, live.match.competition].filter(Boolean).join(' · '), images: t.slice(0, 2).map(x => x.logoUrl ?? x.flagUrl).filter((u): u is string => !!u), route: `/match/${encodeURIComponent(id)}` });
  }, [live?.matchId, live?.match.status]);
  useMatchStream(matchId, d?.realtime?.url, !!d && !isOver(d.match.status));
  const merchOn = useGate()(featureForPath('/shop/products'));
  useMatchAudience(matchId, !!d && !isOver(d.match.status));
  // Lets a button deep in the page ("Ask AI about this") bring the tabs to the top.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrolled = useRef(0);
  // The pinned score line only appears once the big score has scrolled out of view.
  const [pinned, setPinned] = useState(false);
  useEffect(() => { registerScroller({ scrollTo: y => scroll.current?.scrollTo({ y, animated: true }), y: () => scrolled.current }); return () => registerScroller(null); }, []);
  // A push or card names the tab to open: Fantasy is a dialog over the match, the others are tabs.
  const opened = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!wantTab || !d || opened.current === wantTab) return;
    opened.current = wantTab;
    if (wantTab === 'fantasy') showInSheet(`/fantasy/${encodeURIComponent(matchId)}`);
    else setTimeout(() => showTab(wantTab), 200);
  }, [wantTab, !!d]);
  if (unknown) return null;

  const cols = width >= 760 ? 2 : 1;
  const p = d ? panels(d, exp, { wait, set: setDelay }) : null;
  const blocked = exp.enabled === false;
  const over = !!d && isOver(d.match.status);
  const title = d ? d.match.teams.map(t => t.name).join(' v ') : '';
  const head = d ? (
    <View style={{ gap: 6 }}>
      {d.match.status === 'live' ? <View style={styles.liveBadge} accessibilityLabel={tr('Live now')}><View style={styles.liveDot} /><Text style={styles.liveBadgeText}>{tr('LIVE')}</Text></View> : null}
      {phaseLabel(d) ? <Text style={styles.phase}>{phaseLabel(d)}</Text> : null}
      <Text style={styles.venue}>{[d.match.competition, d.match.venue?.name, d.match.conditions?.weather && `${d.match.conditions.temperatureC != null ? `${d.match.conditions.temperatureC}°C, ` : ''}${d.match.conditions.weather.toLowerCase()}`, d.match.conditions?.pitch].filter(Boolean).join(' · ')}</Text>
      {exp.disclosure ? <Muted>{exp.disclosure.text}</Muted> : null}
    </View>
  ) : null;

  // The four tabs. The score, the video and who is at the crease stay above them whichever is open.
  // The server puts a Play tab first on every match layout; it is drawn only when the layout lists it.
  const playTab = d?.experience.layout?.tabs.find(t => t.id === 'play');
  const tabs: MatchTab[] = d && p ? [
    { id: 'predict', label: exp.labels?.tab ?? 'Predict', nodes: [
      over ? <MatchWrapup key="wrap" data={d} />
        : blocked ? <View key="blocked" style={styles.restricted}><Text style={styles.restrictedText}>{exp.restriction?.message ?? exp.message ?? 'Not available where you are.'}</Text></View>
        : <View key="pick" style={styles.col}><MatchStanding matchId={d.matchId} /><PickRail data={d} flash={p.flashOn} /></View>,
      <AnalystPicks key="analysts" matchId={d.matchId} on={!blocked && !over} />,
      <CrowdBar key="crowd" matchId={d.matchId} on={!blocked && !over} />,
      <MatchAd key="ad-picks" data={d} slot="below_picks" />,
      <MatchTop10 key="top10" matchId={d.matchId} />,
      <MatchCommunity key="community" data={d} />,
      <MarketView key="market" matchId={d.matchId} home={d.match.teams[0]?.name ?? 'Home'} away={d.match.teams[1]?.name ?? 'Away'} on={!blocked} />,
    ] },
    ...(playTab ? [{ id: 'play', label: playTab.label || 'Play', nodes: [<PlayTab key="play" data={d} />] }] : []),
    { id: 'commentary', label: 'Commentary', nodes: [
      // Fan chat and the match story are two tabs, so neither is a long scroll below the other.
      <MatchTabs key="comm" tabs={[
        ...(d.experience.layout?.tabs.some(t => t.id === 'wall') ? [{ id: 'chat', label: 'Fan chat', nodes: [<FanWall key="wall" matchId={d.matchId} />] }] : []),
        { id: 'story', label: 'Timeline', nodes: [<AnalystCards key="analyst" data={d} />, ...(p.timelineOn ? [<Timeline key="timeline" data={d} />] : [])] },
      ]} />,
    ] },
    { id: 'together', label: 'Together', nodes: [
      <Together key="actions" matchId={d.matchId} over={over} live={d.match.status === 'live'} cricket={d.experience.layout ? d.experience.layout.family === 'cricket' : d.match.sport === 'cricket'} part="actions" />,
      <MatchFriends key="friends" data={d} />,
      <Together key="more" matchId={d.matchId} over={over} live={d.match.status === 'live'} cricket={d.experience.layout ? d.experience.layout.family === 'cricket' : d.match.sport === 'cricket'} part="more" />,
    ] },
    { id: 'intel', label: 'Stats & AI', alias: ['ai', 'analysis', 'stats', 'players', 'overs', 'result'], nodes: [
      p.tabs.length ? <MatchTabs key="pills" tabs={p.tabs} /> : null,
      <MatchScenarios key="scen" matchId={d.matchId} on={!blocked} />,
      <ParallelCard key="par" matchId={d.matchId} on={!blocked && !over} />,
      <AnalysisDepth key="depth" matchId={d.matchId} on={!blocked} />,
      // Ask AI sits at the foot of the tab, where the thumb is.
      ...(p.aiOn ? [<AskAi key="ai" data={d} />] : []),
    ].filter(Boolean) as ReactNode[] },
    ...(merchOn ? [{ id: 'merch', label: 'Merch', nodes: [<MatchMerch key="merch" />] }] : []),
  ] : [];
  // Predict first, then Stats & AI, then the rest in the order they were built.
  const ORDER = ['predict', 'intel'];
  tabs.sort((x, y) => (ORDER.indexOf(x.id) + 1 || 99) - (ORDER.indexOf(y.id) + 1 || 99));

  return (
    <Screen title={title} fill wide={MAXW}>
      {/* Outside the scroll, so the score is always in view while the rest moves. */}
      {d && pinned ? <ScoreStrip data={d} /> : null}
      <ScrollView ref={scroll} onScroll={e => { const y = e.nativeEvent.contentOffset.y; scrolled.current = y; setPinned(p => (p ? y > 300 : y > 420)); }} scrollEventThrottle={50} style={{ flex: 1 }} contentContainerStyle={{ padding: gutter, paddingBottom: 120, maxWidth: MAXW, width: '100%', alignSelf: 'center' }}>
        {match.isLoading ? <Loading /> : null}
        {match.error && !unknown ? <Problem error={match.error} /> : null}
        {d && p && !over ? <View style={{ marginBottom: spacing.m, gap: spacing.s }}><FeatureUpgrade feature="video_call" /><LiveActions matchId={d.matchId} sport={d.match.sport} />
          <OfferSlot surface="match" sport={d.match.sport} matchId={d.matchId} phase={d.match.lifecycle === 'innings_break' ? 'break' : d.match.status === 'live' ? 'live' : 'pre'} /></View> : null}
        {d && p ? <View style={{ marginBottom: spacing.m }}><MatchActions matchId={d.matchId} predictLabel={exp.labels?.tab ?? 'Predict'} hasPlay={!!d.experience.layout?.tabs.some(t => t.id === 'play')} hasChat={!!d.experience.layout?.tabs.some(t => t.id === 'wall')} over={isOver(d.match.status)} /></View> : null}
        {d && p ? (
          cols === 2 ? (
            <View style={styles.cols}>
              <View style={[styles.col, { flex: 1 }]}>{head}{p.watch}</View>
              <View style={[styles.col, { flex: 1.2 }]}><MatchTabs tabs={tabs} bar="main" /></View>
            </View>
          ) : (
            <View style={styles.col}>{head}{p.watch}<MatchTabs tabs={tabs} bar="main" /></View>
          )
        ) : null}
      </ScrollView>
      {/* Always in view: ask the match analyst, or challenge a friend, from any tab. */}
      {d && p?.aiOn ? <AskBar matchId={d.matchId} /> : null}
      <MatchSheetHost />
    </Screen>
  );
}

const styles = StyleSheet.create({
  cols: { flexDirection: 'row', gap: spacing.l, alignItems: 'flex-start' },
  col: { gap: spacing.m },
  title: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  liveBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.live, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 4 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.text },
  phase: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  liveBadgeText: { color: colors.text, fontSize: sizes.s, fontWeight: '800', letterSpacing: 0.8 },
  venue: { color: colors.textMuted, fontSize: sizes.s },
  fresh: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, flexWrap: 'wrap' },
  pill: { backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, fontSize: sizes.xs, fontWeight: '800', overflow: 'hidden' },
  freshText: { color: colors.textMuted, fontSize: sizes.xs },
  restricted: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l },
  fab: { position: 'absolute', right: spacing.l, bottom: spacing.xl, minHeight: 48, paddingHorizontal: spacing.l, borderRadius: radius.pill, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 8, elevation: 6 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.s, padding: spacing.m, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  barInput: { flex: 1, minHeight: 44, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderHi, backgroundColor: colors.void, color: colors.text, paddingHorizontal: spacing.l, fontSize: sizes.m },
  barBtn: { minHeight: 44, paddingHorizontal: spacing.l, borderRadius: radius.pill, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  barAlt: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.predict },
  barAltText: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  fabText: { color: colors.void, fontSize: sizes.m, fontWeight: '800' },
  maps: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  mapsTitle: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  mapRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.m },
  mapName: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  mapState: { color: colors.textMuted, fontSize: sizes.m, flexShrink: 1, textAlign: 'right' },
  restrictedText: { color: colors.text, fontSize: sizes.m },
});
