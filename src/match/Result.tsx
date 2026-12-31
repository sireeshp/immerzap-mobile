/** The cards a finished match shows: the AI report, the series, and this person's wrap-up of their picks. */
import { showInSheet } from '@/match/sheetOpener';
import { apiBase } from '@/api/config';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, go, Loading, Problem, Windowed } from '@/components/ui';
import { makeReceipt, shareLink, shareTo } from '@/share/api';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { CelebrationCard } from './Celebration';
import { useMatchState, useReport, useSeries, useWrapup, type Fixture, type LeaderRow, type MatchState, type WrapPick } from './finish';
import type { MatchExperience } from './api';
import { tr } from '@/i18n/tr';

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('en-IN')}`;
const tone = (n: number) => (n > 0 ? '#2BD576' : n < 0 ? colors.live : colors.text);
const Eyebrow = ({ children }: { children: string }) => <Text style={styles.eyebrow}>{children}</Text>;

function Stat({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return <View style={styles.stat}><Text style={[styles.statValue, color ? { color } : null]}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

/** The AI match report: headline, what happened, the turning points, who mattered, and how each phase went. */
export function MatchReport({ data }: { data: MatchExperience }) {
  const q = useReport(data.matchId, true);
  const r = q.data;
  if (q.isLoading) return <Loading />;
  if (!r || q.error) return null;
  if (r.status && r.status !== 'ready') return <View style={styles.card}><Eyebrow>{tr('MATCH REPORT')}</Eyebrow><Text style={styles.body}>{tr('The match report is being written. It will appear here in a moment.')}</Text></View>;
  const best = (r.keyPerformers ?? []).slice(0, 5);
  return (
    <View style={styles.card}>
      <Eyebrow>{tr('MATCH REPORT')}</Eyebrow>
      {r.headline ? <Text style={styles.title}>{r.headline}</Text> : null}
      {r.summary ? <Text style={styles.body}>{r.summary}</Text> : null}
      {r.turningPoints?.length ? <><Text style={styles.sub}>{tr('Turning points')}</Text>{r.turningPoints.map((t, i) => <View key={i} style={styles.bullet}><Text style={styles.dot}>●</Text><Text style={[styles.body, { flex: 1 }]}>{t}</Text></View>)}</> : null}
      {best.length ? (
        <>
          <Text style={styles.sub}>{tr('Who mattered')}</Text>
          {best.map(p => <View key={p.name} style={styles.perf}><Text style={styles.perfName}>{p.name}{p.team ? <Text style={styles.muted}>  {p.team}</Text> : null}</Text>{p.note ? <Text style={styles.body}>{p.note}</Text> : null}</View>)}
        </>
      ) : null}
      {r.phases?.length ? (
        <>
          <Text style={styles.sub}>{tr('Phase by phase')}</Text>
          {r.phases.map(t => (
            <View key={t.team} style={styles.phaseTeam}>
              <Text style={styles.perfName}>{t.team}</Text>
              <View style={styles.phaseRow}>{t.phases.map(p => <View key={p.phase} style={styles.phase}><Text style={styles.phaseName}>{p.phase}</Text><Text style={styles.phaseScore}>{p.runs}/{p.wickets}</Text>{p.runRate != null ? <Text style={styles.muted}>{p.runRate.toFixed(1)} {tr('rpo')}</Text> : null}</View>)}</View>
            </View>
          ))}
        </>
      ) : null}
      {r.boundaries ? <View style={styles.phaseRow}>{Object.entries(r.boundaries).map(([team, b]) => <View key={team} style={styles.phase}><Text style={styles.phaseName}>{team}</Text><Text style={styles.phaseScore}>{b.fours} × 4  ·  {b.sixes} × 6</Text></View>)}</View> : null}
      {r.battingReview ? <><Text style={styles.sub}>{tr('Batting')}</Text><Review text={r.battingReview} /></> : null}
      {r.bowlingReview ? <><Text style={styles.sub}>{tr('Bowling')}</Text><Review text={r.bowlingReview} /></> : null}
      {r.whatItMeans ? <><Text style={styles.sub}>{tr('What it means')}</Text><Review text={r.whatItMeans} /></> : null}
      <Text style={styles.fine}>{r.generatedBy === 'ai' ? 'Written by AI from the match record.' : 'Match report.'}</Text>
    </View>
  );
}

/** One text, or a short paragraph per team when the report names them. */
function Review({ text }: { text: string | Record<string, unknown> }) {
  if (typeof text === 'string') return <Text style={styles.body}>{text}</Text>;
  return <>{Object.entries(text).map(([team, t]) => <Text key={team} style={styles.body}><Text style={styles.perfName}>{team}: </Text>{typeof t === 'string' ? t : JSON.stringify(t)}</Text>)}</>;
}

function FixtureRow({ f }: { f: Fixture }) {
  const when = f.startsAt ? new Date(f.startsAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  return (
    <Pressable accessibilityRole="button" style={styles.fixture} onPress={() => go(`/match/${encodeURIComponent(f.matchId)}`)}>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={styles.fixTeams}>
          {f.home?.flagUrl ? <Image source={{ uri: f.home.flagUrl }} style={styles.miniFlag} /> : null}
          <Text style={styles.perfName}>{f.home?.shortName ?? f.home?.name} v {f.away?.shortName ?? f.away?.name}</Text>
          {f.away?.flagUrl ? <Image source={{ uri: f.away.flagUrl }} style={styles.miniFlag} /> : null}
        </View>
        <Text style={styles.muted}>{[f.title, when, f.venue].filter(Boolean).join(' · ')}</Text>
      </View>
      <Text style={styles.link}>{tr('Open')}</Text>
    </Pressable>
  );
}

/** Where the series stands and what comes next. */
export function SeriesCard({ state }: { state?: MatchState | null }) {
  const link = state?.series;
  const q = useSeries(link?.seriesId);
  if (!link) return null;
  const table = q.data?.tables?.[0];
  const cols = (table?.columns ?? []).map(c => (typeof c === 'string' ? { key: c, label: c } : (c as { key: string; label?: string }))).slice(0, 6);
  const headline = link.headline ?? q.data?.headline;
  const next = link.nextMatch ?? q.data?.fixtures?.upcoming?.[0];
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="link" onPress={() => go(`/season/${link.seriesId}`)}><Eyebrow>{`${(link.name ?? 'SERIES').toUpperCase()}  ›`}</Eyebrow></Pressable>
      {headline ? <Text style={styles.title}>{headline}</Text> : null}
      {link.round || link.matchNumber ? <Text style={styles.muted}>{[link.round, link.matchNumber ? `Match ${link.matchNumber}` : ''].filter(Boolean).join(' · ')}</Text> : null}
      {table?.rows?.length && cols.length ? (
        <View style={styles.table}>
          <View style={styles.tr}>{cols.map((c, i) => <Text key={c.key} style={[styles.th, i === 0 && { flex: 2.4, textAlign: 'left' }]}>{c.label ?? c.key}</Text>)}</View>
          {table.rows.slice(0, 8).map((row, ri) => <View key={ri} style={styles.tr}>{cols.map((c, i) => <Text key={c.key} style={[styles.td, i === 0 && { flex: 2.4, textAlign: 'left', fontWeight: '700' }]} numberOfLines={1}>{String(row[c.key] ?? '')}</Text>)}</View>)}
        </View>
      ) : null}
      {next ? <><Text style={styles.sub}>{tr('Next match')}</Text><FixtureRow f={next} /></> : null}
    </View>
  );
}

function Pickline({ p }: { p: WrapPick }) {
  const good = p.result === 'correct' || p.status === 'won';
  const bad = p.result === 'missed' || p.status === 'lost';
  return (
    <View style={styles.pick}>
      <Text style={{ color: good ? '#2BD576' : bad ? colors.live : colors.textMuted, fontSize: sizes.l }}>{good ? '✓' : bad ? '✕' : '•'}</Text>
      <View style={{ flex: 1 }}><Text style={styles.perfName}>{p.label}</Text>{p.market ? <Text style={styles.muted}>{p.market}</Text> : null}</View>
      {p.pointsEarned != null ? <Text style={[styles.pts, { color: tone(p.pointsEarned) }]}>{signed(p.pointsEarned)}</Text> : null}
    </View>
  );
}

function Board({ rows }: { rows: LeaderRow[] }) {
  return (
    <View style={{ gap: 4 }}>
      {rows.map(r => (
        <View key={r.userId} style={[styles.rank, r.isCurrentUser && { borderColor: colors.brand, backgroundColor: `${colors.brand}18` }]}>
          <Text style={styles.rankNo}>{r.rank}</Text>
          <Text style={[styles.perfName, { flex: 1 }]} numberOfLines={1}>{r.displayName ?? 'Player'}</Text>
          <Text style={styles.muted}>{r.correctPicks}/{r.picks}</Text>
          <Text style={[styles.pts, { color: tone(r.pointsNet), minWidth: 56, textAlign: 'right' }]}>{signed(r.pointsNet)}</Text>
        </View>
      ))}
    </View>
  );
}

/** A picture of the win to post: the server draws it (story, square or link preview) from its own record, with the streak, the points and a code to scan. */
/** Receipt pictures are served by the API; point a link that names another host at it. */
const fromApi = (url: string) => url.replace(/^https?:\/\/[^/]+(?=\/receipts\/)/, apiBase());

function ShareResult({ matchId, streak, points, correct, picks, rank }: { matchId: string; streak: number; points: number; correct: number; picks: number; rank?: string }) {
  const [kind, setKind] = useState<'match' | 'streak'>('match');
  const make = useMutation({ mutationFn: (k: 'match' | 'streak') => { setKind(k); return makeReceipt(k, k === 'match' ? matchId : ''); } });
  const r = make.data;
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <View style={styles.hi}>
      <Text style={styles.chipLabel}>{tr('SHOW IT OFF')}</Text>
      {r ? (
        <>
          {/* The server's picture, read from the API host (older answers name the website, which has no such file); if it cannot load, the card is drawn here from the same numbers. */}
          {!imageFailed ? <Image source={{ uri: fromApi(r.images.story) }} accessibilityLabel={r.headline} style={styles.receipt} resizeMode="contain" onError={() => setImageFailed(true)} /> : (
          <View style={styles.winCard} accessibilityLabel={r.headline}>
            <Text style={styles.winBrand}>IMMERZAP</Text>
            <Text style={styles.winPoints}>{signed(points)}</Text>
            <Text style={styles.winUnit}>{tr('points')}</Text>
            <Text style={styles.winLine}>{correct}/{picks} {tr('picks right')}{streak >= 2 ? `  ·  ${streak}-${tr('win streak')}` : ''}{rank ? `  ·  ${rank}` : ''}</Text>
          </View>)}
          <Text style={styles.perfName}>{r.headline}</Text>
          <View style={styles.chips}>
            <Pressable accessibilityRole="button" style={styles.share} onPress={() => shareLink(r.link)}><Text style={styles.shareText}>{tr('Share')}</Text></Pressable>
            {(['whatsapp', 'telegram', 'x'] as const).map(a => <Pressable key={a} accessibilityRole="button" style={styles.share} onPress={() => shareTo(r.link, a)}><Text style={styles.shareText}>{{ whatsapp: 'WhatsApp', telegram: 'Telegram', x: 'X' }[a]}</Text></Pressable>)}
          </View>
        </>
      ) : (
        <View style={{ gap: spacing.s }}>
          <Button label={tr('MAKE MY WIN CARD')} busy={make.isPending} onPress={() => make.mutate('match')} />
          {streak >= 3 ? <Button secondary label={`SHARE MY ${streak}-WIN STREAK`} busy={make.isPending && kind === 'streak'} onPress={() => make.mutate('streak')} /> : null}
        </View>
      )}
      <Problem error={make.error} />
    </View>
  );
}

/** What this person made of the match: points, accuracy, best calls, where they finished among everyone and their friends. */
export function MatchWrapup({ data }: { data: MatchExperience }) {
  const q = useWrapup(data.matchId, true);
  const [friends, setFriends] = useState(false);
  const [all, setAll] = useState(false);
  const w = q.data;
  if (q.isLoading) return <Loading />;
  if (!w || q.error) return null;
  if (!w.picks) return <View style={styles.card}><Eyebrow>{tr('YOUR MATCH')}</Eyebrow><Text style={styles.body}>{tr('You did not make a pick on this match. Next time, your points and rank will be here.')}</Text></View>;
  const lb = w.matchLeaderboard;
  const rows = (friends ? lb?.friends : lb?.items) ?? [];
  const decided = w.correct + w.missed;
  const badges = (w.badges ?? []).map(b => (typeof b === 'string' ? b : b.name ?? b.key ?? '')).filter(Boolean);
  const list = w.picksList ?? [];
  return (
    <View style={styles.card}>
      <Eyebrow>{tr('YOUR MATCH')}</Eyebrow>
      <View style={styles.netRow}>
        <Text style={[styles.net, { color: tone(w.pointsNet) }]}>{signed(w.pointsNet)}</Text>
        <Text style={styles.netUnit}>{tr('points')}</Text>
        {lb?.me ? <View style={styles.rankPill}><Text style={styles.rankPillText}>#{lb.me.rank} {tr('of')} {lb.players}</Text></View> : null}
      </View>
      {!w.settled ? <Text style={styles.fine}>{w.open} {w.open === 1 ? 'pick is' : 'picks are'} {tr('still being decided.')}</Text> : null}
      <View style={styles.stats}>
        <Stat label={tr('Correct')} value={w.correct} color="#2BD576" />
        <Stat label={tr('Missed')} value={w.missed} color={w.missed ? colors.live : undefined} />
        <Stat label={tr('Accuracy')} value={decided ? `${Math.round((100 * w.correct) / decided)}%` : '–'} />
        <Stat label={tr('Won')} value={signed(w.pointsWon)} color="#2BD576" />
        <Stat label={tr('Lost')} value={w.pointsLost ? signed(-w.pointsLost) : '0'} color={w.pointsLost ? colors.live : undefined} />
      </View>
      {w.bestPick || w.hardestCorrectPick ? (
        <View style={{ gap: spacing.s }}>
          {w.bestPick ? <View style={styles.hi}><Text style={styles.chipLabel}>{tr('BEST CALL')}</Text><Pickline p={w.bestPick} /></View> : null}
          {w.hardestCorrectPick && w.hardestCorrectPick.pickId !== w.bestPick?.pickId ? <View style={styles.hi}><Text style={styles.chipLabel}>{tr('TOUGHEST CALL YOU GOT RIGHT')}</Text><Pickline p={w.hardestCorrectPick} /></View> : null}
        </View>
      ) : null}
      <View style={styles.stats}>
        <Stat label={tr('Streak')} value={w.streak ?? 0} />
        <Stat label={tr('Best streak')} value={w.bestStreak ?? 0} />
        <Stat label={tr('Shields')} value={w.shields ?? 0} />
        <Stat label={tr('Total points')} value={(w.totalPoints ?? 0).toLocaleString('en-IN')} />
      </View>
      {badges.length ? <View style={styles.chips}>{badges.map(b => <View key={b} style={styles.badge}><Text style={styles.badgeText}>{b.replace(/_/g, ' ')}</Text></View>)}</View> : null}
      {lb ? (
        <>
          <View style={styles.tabs}>
            {[['Everyone', false], ['Friends', true]].map(([l, f]) => <Pressable key={String(l)} accessibilityRole="tab" accessibilityState={{ selected: friends === f }} style={[styles.tab, friends === f && styles.tabOn]} onPress={() => setFriends(f as boolean)}><Text style={[styles.tabText, friends === f && { color: colors.text }]}>{String(l)}</Text></Pressable>)}
          </View>
          {rows.length ? <Board rows={rows.slice(0, 5)} /> : <Text style={styles.muted}>{friends ? 'None of your friends played this match.' : 'No one else played.'}</Text>}
          {lb.me && !rows.slice(0, 5).some(r => r.isCurrentUser) && !friends ? <Board rows={[lb.me]} /> : null}
        </>
      ) : null}
      {list.length ? (
        <>
          <Pressable accessibilityRole="button" onPress={() => setAll(v => !v)}><Text style={styles.link}>{all ? 'Hide' : 'Show'} {tr('all')} {list.length} {tr('of your picks')}</Text></Pressable>
          {all ? <Windowed items={list} step={20} gap={0} noun="picks" render={p => <Pickline key={p.pickId} p={p} />} /> : null}
        </>
      ) : null}
      {w.settled && w.correct > 0 ? <ShareResult matchId={data.matchId} streak={w.streak ?? 0} points={w.pointsNet} correct={w.correct} picks={w.picks} rank={lb?.me ? `#${lb.me.rank} ${tr('of')} ${lb.players}` : undefined} /> : null}
      <Pressable accessibilityRole="button" style={styles.btn} onPress={() => { if (!showInSheet('/betting/bets')) go('/betting/bets'); }}><Text style={styles.btnText}>{tr('View my picks')}</Text></Pressable>
    </View>
  );
}

/** The top of a finished match: the winner's flag with fireworks, the result and the prizes. */
export function FinishedHero({ data }: { data: MatchExperience }) {
  const state = useMatchState(data, true).data;
  const report = useReport(data.matchId, true).data;
  const exp = data as MatchExperience & Partial<MatchState>;
  const potm = report?.playerOfTheMatch?.name ? { name: report.playerOfTheMatch.name, team: report.playerOfTheMatch.team ?? undefined } : null;
  return <CelebrationCard data={data} winner={exp.winner ?? state?.winner} celebration={exp.celebration ?? state?.celebration} awards={exp.awards ?? state?.awards} series={exp.series ?? state?.series} potm={potm} />;
}

/** The first tab of a finished match: the report, then the series. */
export function ResultTab({ data }: { data: MatchExperience }) {
  const state = useMatchState(data, true).data;
  const exp = data as MatchExperience & Partial<MatchState>;
  return <><MatchReport data={data} /><SeriesCard state={{ ...state, series: exp.series ?? state?.series }} /></>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.m },
  eyebrow: { ...typography.eyebrow, color: colors.textMuted, fontSize: sizes.xs },
  title: { color: colors.text, fontSize: sizes.xl, fontWeight: '800', lineHeight: 26 },
  sub: { color: colors.text, fontSize: sizes.m, fontWeight: '800', marginTop: spacing.s },
  body: { color: colors.textMuted, fontSize: sizes.m, lineHeight: 21 },
  muted: { color: colors.textMuted, fontSize: sizes.s },
  fine: { color: colors.textDim, fontSize: sizes.xs },
  bullet: { flexDirection: 'row', gap: spacing.s, alignItems: 'flex-start' },
  dot: { color: colors.brand, fontSize: 8, marginTop: 7 },
  perf: { gap: 2, borderLeftWidth: 3, borderLeftColor: colors.brand, paddingLeft: spacing.m },
  perfName: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  phaseTeam: { gap: spacing.s },
  phaseRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  phase: { flexGrow: 1, flexBasis: 96, borderRadius: radius.md, backgroundColor: colors.ink, borderWidth: 1, borderColor: colors.border, padding: spacing.s, alignItems: 'center', gap: 2 },
  phaseName: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '700' },
  phaseScore: { color: colors.text, fontSize: sizes.l, ...typography.mono },
  fixture: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, backgroundColor: colors.ink, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.m },
  fixTeams: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  miniFlag: { width: 22, height: 15, borderRadius: 2 },
  link: { color: colors.brandHi, fontSize: sizes.s, fontWeight: '800' },
  table: { gap: 2 },
  tr: { flexDirection: 'row', gap: 4, paddingVertical: 5, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  th: { flex: 1, color: colors.textDim, fontSize: sizes.xs, fontWeight: '800', textAlign: 'center' },
  td: { flex: 1, color: colors.text, fontSize: sizes.s, textAlign: 'center' },
  netRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.s, flexWrap: 'wrap' },
  net: { fontSize: 44, ...typography.mono },
  netUnit: { color: colors.textMuted, fontSize: sizes.m, fontWeight: '700', flex: 1 },
  rankPill: { backgroundColor: `${colors.brand}22`, borderColor: colors.brand, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.m, paddingVertical: 4 },
  rankPillText: { color: colors.text, fontSize: sizes.s, fontWeight: '800' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  stat: { flexGrow: 1, flexBasis: 76, borderRadius: radius.md, backgroundColor: colors.ink, borderWidth: 1, borderColor: colors.border, paddingVertical: spacing.s, alignItems: 'center', gap: 2 },
  statValue: { color: colors.text, fontSize: sizes.l, ...typography.mono },
  statLabel: { color: colors.textDim, fontSize: sizes.xs, fontWeight: '700' },
  hi: { backgroundColor: colors.ink, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: 4 },
  chipLabel: { color: colors.textDim, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  badge: { backgroundColor: '#FFC85722', borderColor: '#FFC857', borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.m, paddingVertical: 4 },
  badgeText: { color: '#FFC857', fontSize: sizes.xs, fontWeight: '800', textTransform: 'capitalize' },
  tabs: { flexDirection: 'row', gap: spacing.s },
  tab: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.l, paddingVertical: 7 },
  tabOn: { borderColor: colors.brand, backgroundColor: `${colors.brand}22` },
  tabText: { color: colors.textMuted, fontSize: sizes.s, fontWeight: '700' },
  rank: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: 'transparent', paddingVertical: 6, paddingHorizontal: spacing.s },
  rankNo: { color: colors.textMuted, fontSize: sizes.s, ...typography.mono, width: 24 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  pts: { fontSize: sizes.m, ...typography.mono },
  winCard: { alignItems: 'center', gap: 4, paddingVertical: spacing.xl, paddingHorizontal: spacing.l, borderRadius: radius.lg, backgroundColor: `${colors.predict}22`, borderWidth: 2, borderColor: colors.brand },
  winBrand: { color: colors.brand, letterSpacing: 4, fontWeight: '900', fontSize: sizes.s },
  winPoints: { color: '#2BD576', fontSize: 56, fontWeight: '900' },
  winUnit: { color: colors.textMuted, fontSize: sizes.m, fontWeight: '700' },
  winLine: { color: colors.text, fontSize: sizes.s, fontWeight: '700', marginTop: spacing.s, textAlign: 'center' },
  receipt: { width: '100%', aspectRatio: 9 / 16, maxHeight: 420, borderRadius: radius.md, backgroundColor: colors.ink },
  share: { backgroundColor: colors.ink, borderColor: colors.brand, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.l, paddingVertical: 8 },
  shareText: { color: colors.text, fontSize: sizes.s, fontWeight: '800' },
  btn: { minHeight: 44, borderRadius: radius.pill, backgroundColor: colors.predict, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
});
