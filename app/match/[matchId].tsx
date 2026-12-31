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
import { ChatButton, DelayBanner, MatchPerks, MatchShop, MatchToolbar, NextUp, OpenSummary } from '@/match/Header';
import { useGate, featureForPath } from '@/api/gate';
import { TeamsTab } from '@/match/Esports';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiError } from '@/api/http';
import { Loading, Muted, Problem, Screen } from '@/components/ui';
import { isInPlay, isOver, useMatchExperience, type MatchExperience } from '@/match/api';
import { PickRail } from '@/match/PickRail';
import { ScoreStrip } from '@/match/ScoreStrip';
import { Scoreboard } from '@/match/Scoreboard';
import { FansVersusCreator, LeagueJoinCard } from '@/league/League';
import { AnalystCards } from '@/match/Chat';
import { useCan } from '@/predict/api';
import { useSession } from '@/state/session';
import { BallCompare, OverByOver, PhaseAnalysis, SeriesLeaders, WinProbability } from '@/match/Live';
import { MatchMomentum } from '@/match/Momentum';
import { matchTab } from '@/match/tabName';
import { MatchTabs, registerScroller, showTab, type MatchTab } from '@/match/Tabs';
import { ScorecardPanel } from '@/match/Scorecard';
import { AtTheCrease, Compare, Charts, Players, Stats, Timeline } from '@/match/Sections';
import { FinishedHero, MatchWrapup, ResultTab } from '@/match/Result';
import { AnalysisDepth, MatchScenarios, ParallelCard } from '@/match/Games';
import { MarketView } from '@/match/Extras';
import { Together } from '@/match/Together';
import { MatchBrief } from '@/match/Brief';
import { BiggestCalls } from '@/match/BiggestCalls';
import { MakeGame, MatchGamesList } from '@/match/GamesShelf';
import { StatTiles } from '@/match/StatTiles';
import { LiveMoments } from '@/match/LiveMoments';
import { FanWall } from '@/match/Wall';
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
  const over = isOver(data.match.status);
  // A finished match opens on who won; the live feed label and the crease have nothing left to say.
  if (over) watch.push(<FinishedHero key="hero" data={data} />);
  if (on.has('overview')) { if (!over) watch.push(<Fresh key="fresh" data={data} />); watch.push(<Scoreboard key="score" data={data} />); watch.push(<BreakBanner key="break" data={data} />);
    if (!over) { watch.push(<BillboardTicker key="billboard" matchId={data.matchId} on />); watch.push(<TvDelay key="tv" data={data} value={tv.wait} onChange={tv.set} />); } watch.push(<MatchAd key="ad-score" data={data} slot="below_scoreboard" />); }
  // An esports match with a broadcast leads with the player; everywhere else the streams sit under the score.
  const esports = data.experience.layout?.family === 'esports' || data.match.sport === 'generic';
  if (esports) watch.unshift(<MatchStreams key="streams" data={data} first />); else watch.push(<MatchStreams key="streams" data={data} />);
  // Who is winning sits right under the score, before the video (the design's order).
  const winProb = (data.markets[0]?.selections ?? []).filter(x => x.probability != null).length >= 2;
  if (winProb && !over) watch.push(<WinProbability key="win" data={data} />);
  if (matchupOn && !over && (has('players', 'playerStatistics') || on.has('overview'))) watch.push(<AtTheCrease key="crease" data={data} />);
  if (has('overview', 'liveVideo') && data.video?.available) watch.push(<VideoPanel key="video" data={data} />);
  // Everything below the live score sits behind four tabs; the Stats tab has its own pills, and a pill with nothing to show is left out.
  const isWicket = (c: { chartId: string }) => /wicket/i.test(c.chartId);
  const maps = (data.esports ?? data.experience.esports)?.games?.length ? [<MapsTab key="maps" data={data} />] : [];
  // What each server tab id draws, and which pill it joins.
  const draw: Record<string, { pill: string; nodes: () => ReactNode[] }> = {
    overs: { pill: 'live', nodes: () => (cricket && data.resources.overSummaries ? [<StatTiles key="tiles" data={data} />, <OverByOver key="overs" data={data} />] : []) },
    maps: { pill: 'live', nodes: () => maps },
    teams: { pill: 'teams', nodes: () => [<TeamsTab key="teams" matchId={data.matchId} />] },
    analysis: { pill: 'analysis', nodes: () => [
      ...(winProb && over ? [<WinProbability key="win" data={data} />] : []),
      ...(data.resources.analysis ? [<PhaseAnalysis key="analysis" data={data} />] : []),
      <AnalysisDepth key="depth" matchId={data.matchId} on />,
    ] },
    statistics: { pill: 'analysis', nodes: () => (has('statistics') ? [<Stats key="stats" data={data} />] : []) },
    scorecard: { pill: 'scorecard', nodes: () => (data.resources.scorecard ? [<ScorecardPanel key="scorecard" data={data} />] : []) },
    charts: { pill: 'live', nodes: () => (has('charts', 'interactiveCharts') ? [<Charts key="charts" data={data} show={c => !isWicket(c)} />] : []) },
    series: { pill: 'series', nodes: () => (data.resources.seriesStats ? [<SeriesLeaders key="series" data={data} />] : []) },
    comparison: { pill: 'analysis', nodes: () => (cricket && data.resources.ballComparison && has('charts', 'interactiveCharts') ? [<BallCompare key="ballcmp" data={data} />] : []) },
    players: { pill: 'players', nodes: () => (has('players', 'playerStatistics') ? [<Players key="players" data={data} />, <Compare key="cmp" data={data} />] : []) },
  };
  draw.lineups = draw.players!; draw.boxscore = draw.players!;
  const ids = layout ? [...layout.tabs].sort((x, y) => (x.order ?? 0) - (y.order ?? 0)) : ['overs', 'analysis', 'statistics', 'scorecard', 'charts', 'series', 'comparison', 'players'].map(id => ({ id, label: '' }));
  const pills = new Map<string, MatchTab>();
  const names: Record<string, string> = { live: 'Live', scorecard: 'Scorecard', analysis: 'Analysis', series: 'Series', players: 'Players', teams: 'Teams' };
  for (const t of ids) {
    const d = draw[t.id];
    if (!d) continue;
    const nodes = d.nodes();
    if (!nodes.length) continue;
    const have = pills.get(d.pill);
    if (have) have.nodes.push(...nodes);
    // The pill takes the server's word for what it is called (Over by over, Maps, Box score).
    else pills.set(d.pill, { id: d.pill, label: names[d.pill]!, nodes: [...nodes] });
  }
  const tabs: MatchTab[] = [];
  tabs.push(...['live', 'scorecard', 'analysis', 'series', 'players', 'teams'].flatMap(k => (pills.has(k) ? [pills.get(k)!] : [])));
  // Tactics and the AI coach open as dialogs over the match.
  if (has('ai', 'aiChat') || cricket) tabs.push({ id: 'coach', label: 'AI Coach', nodes: [<LaunchCard key="coach" title="AI Coach" text="Three things to try, from how this match is going." button="Open" path={`/coach/${encodeURIComponent(data.matchId)}`} />, <LaunchCard key="tactics" title="Tactics" text="Field settings, plans and what each side is trying." button="Open" path={`/tactics/${encodeURIComponent(data.matchId)}`} />] });
  return { watch, read, side, tabs, history: has('activity'), aiOn: has('ai', 'aiChat'), timelineOn: has('timeline'), flashOn: (layout ? layout.flash?.enabled !== false : true) && data.openSelectionCount !== 0 };
}

/** A card with one button that opens a dialog over the match. */
function LaunchCard({ title, text, button, path }: { title: string; text: string; button: string; path: string }) {
  return (
    <View style={styles.maps}>
      <Text style={styles.mapsTitle}>{tr(title)}</Text>
      <Text style={styles.mapState}>{tr(text)}</Text>
      <Pressable accessibilityRole="button" style={styles.launch} onPress={() => { if (!showInSheet(path)) router.push(path as Href); }}><Text style={styles.launchText}>{tr(button)}</Text></Pressable>
    </View>
  );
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
    // An old link that says tab=play becomes tab=predict, in the address too.
    if (matchTab(wantTab) !== wantTab) router.setParams({ tab: matchTab(wantTab) });
    if (wantTab === 'fantasy') showInSheet(`/fantasy/${encodeURIComponent(matchId)}`);
    else setTimeout(() => showTab(matchTab(wantTab)), 200);
  }, [wantTab, !!d]);
  if (unknown) return null;

  const cols = width >= 760 ? 2 : 1;
  const p = d ? panels(d, exp, { wait, set: setDelay }) : null;
  const blocked = exp.enabled === false;
  const over = !!d && isOver(d.match.status);
  const title = d ? d.match.teams.map(t => t.name).join(' v ') : '';
  const head = d ? (
    <View style={{ gap: spacing.s }}>
      <MatchToolbar data={d} phase={phaseLabel(d)}>{exp.disclosure ? <Muted>{exp.disclosure.text}</Muted> : null}</MatchToolbar>
      <DelayBanner data={d} />
    </View>
  ) : null;

  // The four tabs. The score, the video and who is at the crease stay above them whichever is open.
  // The server puts a Play tab first on every match layout; it is drawn only when the layout lists it.
  const tabs: MatchTab[] = d && p ? [
    { id: 'predict', label: exp.labels?.tab ?? 'Predict', nodes: [
      <MatchTabs key="predict-pills" tabs={[
        { id: 'open', label: 'Open now', nodes: [
          over ? null : <OpenSummary key="summary" data={d} />,
          over ? null
            : blocked ? <View key="blocked" style={styles.restricted}><Text style={styles.restrictedText}>{exp.restriction?.message ?? exp.message ?? 'Not available where you are.'}</Text></View>
            : <View key="pick" style={styles.col}><MatchStanding matchId={d.matchId} /><PickRail data={d} flash={p.flashOn} mode="open" /></View>,
          <MatchAd key="ad-picks" data={d} slot="below_picks" />,
        ].filter(Boolean) as ReactNode[] },
        ...(!over && !blocked ? [{ id: 'all', label: 'All markets', nodes: [<PickRail key="all" data={d} flash={p.flashOn} mode="all" />] }] : []),
        { id: 'insights', label: 'Insights', nodes: [
          <BiggestCalls key="biggest" matchId={d.matchId} on={!blocked && !over} />,
          <MatchBrief key="brief" matchId={d.matchId} on={!blocked} />,
          <AnalystPicks key="analysts" matchId={d.matchId} on={!blocked && !over} />,
          <CrowdBar key="crowd" matchId={d.matchId} on={!blocked && !over} />,
          <MatchTop10 key="top10" matchId={d.matchId} />,
          <MatchMomentum key="momentum" matchId={d.matchId} live={d.match.status === 'live' && !blocked && ['cricket', 'football'].includes(d.match.sport)} />,
          <MarketView key="market" matchId={d.matchId} home={d.match.teams[0]?.name ?? 'Home'} away={d.match.teams[1]?.name ?? 'Away'} on={!blocked} />,
        ] },
        { id: 'mine', label: 'My picks', nodes: [<PickRail key="mine" data={d} flash={false} mode="picked" />] },
      ]} />,
    ] },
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
    { id: 'games', label: 'Games', nodes: [
      <LiveMoments key="moments" matchId={d.matchId} status={d.match.status} over={over} />,
      <MatchGamesList key="games" matchId={d.matchId} />,
      <MatchScenarios key="scen" matchId={d.matchId} on={!blocked} cricket={d.experience.layout ? d.experience.layout.family === 'cricket' : d.match.sport === 'cricket'} status={d.match.status} />,
      <ParallelCard key="par" matchId={d.matchId} on={!blocked && !over} />,
      <MatchCommunity key="community" data={d} />,
      <MakeGame key="make" matchId={d.matchId} />,
    ] },
    { id: 'intel', label: 'Stats', alias: ['ai', 'analysis', 'stats', 'players', 'overs'], nodes: [
      p.tabs.length ? <MatchTabs key="pills" tabs={p.tabs} /> : null,
      // Ask AI sits at the foot of the tab, where the thumb is.
    ].filter(Boolean) as ReactNode[] },
    ...(over ? [{ id: 'result', label: 'Result', alias: ['result'], nodes: [<MatchWrapup key="wrap2" data={d} />, <ResultTab key="report" data={d} />, <NextUp key="next" data={d} />] }] : []),
  ] : [];
  // Predict first, then Together, then Stats & AI, then the rest in the order they were built.
  const ORDER = over ? ['result', 'predict', 'games', 'together', 'intel'] : ['predict', 'games', 'together', 'intel'];
  tabs.sort((x, y) => (ORDER.indexOf(x.id) + 1 || 99) - (ORDER.indexOf(y.id) + 1 || 99));

  return (
    <Screen title={title} fill wide={MAXW}>
      {/* Outside the scroll, so the score is always in view while the rest moves. */}
      {d && pinned ? <ScoreStrip data={d} maxWidth={MAXW} /> : null}
      <ScrollView ref={scroll} onScroll={e => { const y = e.nativeEvent.contentOffset.y; scrolled.current = y; setPinned(p => (p ? y > 300 : y > 420)); }} scrollEventThrottle={50} style={{ flex: 1 }} contentContainerStyle={{ padding: gutter, paddingBottom: 120, maxWidth: MAXW, width: '100%', alignSelf: 'center' }}>
        <LeagueJoinCard />
        <FansVersusCreator matchId={matchId} />
        {match.isLoading ? <Loading /> : null}
        {match.error && !unknown ? <Problem error={match.error} /> : null}
        {d && p && !over ? <View style={{ marginBottom: spacing.m, gap: spacing.s }}><FeatureUpgrade feature="video_call" /><LiveActions matchId={d.matchId} sport={d.match.sport} />
          <OfferSlot surface="match" sport={d.match.sport} matchId={d.matchId} phase={d.match.lifecycle === 'innings_break' ? 'break' : d.match.status === 'live' ? 'live' : 'pre'} /></View> : null}
        {d && p && cols === 1 ? <View style={{ marginBottom: spacing.m }}><MatchActions matchId={d.matchId} predictLabel={exp.labels?.tab ?? 'Predict'} hasPlay={!!d.experience.layout?.tabs.some(t => t.id === 'play')} hasChat={!!d.experience.layout?.tabs.some(t => t.id === 'wall')} over={isOver(d.match.status)} inPlay={isInPlay(d.match.status)} /></View> : null}
        {d && p ? (
          cols === 2 ? (
            <View style={styles.cols}>
              <View style={[styles.col, { flex: 1 }]}>
                {head}{p.watch}
                <MatchActions matchId={d.matchId} predictLabel={exp.labels?.tab ?? 'Predict'} hasPlay={!!d.experience.layout?.tabs.some(t => t.id === 'play')} hasChat={!!d.experience.layout?.tabs.some(t => t.id === 'wall')} over={isOver(d.match.status)} inPlay={isInPlay(d.match.status)} />
                {merchOn ? <MatchShop /> : null}<MatchPerks matchId={d.matchId} />
              </View>
              <View style={[styles.col, { flex: 1.2 }]}><MatchTabs tabs={tabs} bar="main" /><ChatButton matchId={d.matchId} /></View>
            </View>
          ) : (
            <View style={styles.col}>{head}{p.watch}<MatchTabs tabs={tabs} bar="main" /><ChatButton matchId={d.matchId} />{merchOn ? <MatchShop /> : null}<MatchPerks matchId={d.matchId} /></View>
          )
        ) : null}
      </ScrollView>
      {/* Always in view: ask the match analyst, or challenge a friend, from any tab. */}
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
  launch: { minHeight: 44, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center' },
  launchText: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  restrictedText: { color: colors.text, fontSize: sizes.m },
});
