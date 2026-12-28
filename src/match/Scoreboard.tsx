/** The live scoreboard: teams, the score, what is needed, and the last balls. Any sport; cricket adds the chase. */
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { kickoff, lateBy } from './time';
import { isOver, type MatchExperience, type Team } from './api';
import { atCrease } from './crease';
import { cricketKind, inningsLine, ordinal } from './format';
import { useResource, type Scorecard } from './api';
import { TeamCrest } from '@/components/TeamCrest';
import { tr } from '@/i18n/tr';

function Crest({ team }: { team: Team }) {
  return <TeamCrest name={team.name} shortName={team.shortName} color={team.color} url={team.flagUrl ?? team.logoUrl} size={48} />;
}

/** A Test the way a score page shows it: each side's innings in a column, with 1st / 2nd between, and who leads. */
function TestHeader({ data, home, away }: { data: MatchExperience; home: Team; away: Team }) {
  const q = useResource<Scorecard>(data.resources.scorecard, 'scorecard', data.revision);
  const inns = (q.data?.innings ?? []).filter(i => i.runs != null);
  const of = (t: Team) => inns.filter(i => i.teamId === t.teamId);
  const h = of(home), a = of(away);
  const rows = Math.max(h.length, a.length, 1);
  const cell = (i?: (typeof inns)[number]) => i ? (
    <View style={{ alignItems: 'center' }}>
      <Text style={[styles.testRuns, i.isCurrent && { color: colors.text }]}>{inningsLine(i.runs, i.wickets, (i as { declared?: boolean }).declared)}</Text>
      {i.isCurrent && i.oversDisplay ? <Text style={styles.sub}>({i.oversDisplay})</Text> : null}
    </View>
  ) : <Text style={styles.testRuns}>{' '}</Text>;
  return (
    <View style={styles.testBox}>
      <View style={styles.testRow}>
        <View style={styles.testTeam}><Crest team={home} /><Text style={styles.name}>{home.name}</Text></View>
        <View style={{ flex: 1.4, gap: spacing.s }}>
          {Array.from({ length: rows }, (_, k) => (
            <View key={k} style={styles.testRow}>
              <View style={{ flex: 1, alignItems: 'center' }}>{cell(h[k])}</View>
              <Text style={[styles.sub, { width: 36, textAlign: 'center' }]}>{ordinal(k + 1)}</Text>
              <View style={{ flex: 1, alignItems: 'center' }}>{cell(a[k])}</View>
            </View>
          ))}
        </View>
        <View style={styles.testTeam}><Crest team={away} /><Text style={styles.name}>{away.name}</Text></View>
      </View>
    </View>
  );
}

function Ball({ v }: { v: string }) {
  const wicket = v === 'W';
  const boundary = v === '4' || v === '6';
  return (
    <View style={[styles.ball, boundary && { borderColor: colors.brand }, wicket && { backgroundColor: colors.live, borderColor: colors.live }]}>
      <Text style={styles.ballText}>{v}</Text>
    </View>
  );
}

function Countdown({ seconds }: { seconds: number }) {
  const [end] = useState(() => Date.now() + seconds * 1000);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 30_000); return () => clearInterval(t); }, []);
  const left = Math.max(0, Math.floor((end - Date.now()) / 1000));
  const parts: [number, string][] = [[Math.floor(left / 86400), 'DAYS'], [Math.floor((left % 86400) / 3600), 'HOURS'], [Math.floor((left % 3600) / 60), 'MIN']];
  return <View style={{ flexDirection: 'row', gap: spacing.s }}>{parts.map(([n, l]) => <View key={l} style={styles.tick}><Text style={styles.tickN}>{n}</Text><Text style={styles.tickL}>{l}</Text></View>)}</View>;
}

export function Scoreboard({ data }: { data: MatchExperience }) {
  const { match, scoreboard: s } = data;
  const home = match.teams.find(t => t.side === 'home');
  const away = match.teams.find(t => t.side === 'away');
  const over = isOver(match.status);
  const kind = cricketKind((match as { format?: string }).format, match.sport);
  const test = kind.kind === 'test';
  const chase = s?.runs != null;
  const batting = match.teams.find(t => t.teamId === s?.battingTeamId);
  const other = match.teams.find(t => t.teamId !== s?.battingTeamId);
  const first = s?.firstInnings;
  const live = atCrease(data);
  const teamName = (id?: string) => match.teams.find(t => t.teamId === id)?.shortName ?? '';
  // Chasing only when the feed says it is the second innings or gives a target: never guessed from having a first-innings score.
  // In a Test the side batting second (or third) is not chasing; only a fourth innings has a target.
  const chasing = test ? !!s?.target : (s?.innings ?? 0) >= 2 || !!s?.target;
  const score = (s as { score?: { home: number; away: number }; clock?: string } | undefined);
  const boxes = chase && !over ? [
    s?.runsRequired != null ? ['Need', `${s.runsRequired}`, `off ${s.ballsRemaining} balls`] : null,
    s?.requiredRunRate != null ? ['Required rate', s.requiredRunRate.toFixed(2)] : null,
    s?.currentRunRate != null ? ['Current rate', s.currentRunRate.toFixed(2)] : null,
    s?.partnership ? ['Partnership', `${s.partnership.runs} off ${s.partnership.balls}`] : null,
  ].filter(Boolean) as string[][] : [];
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <Text style={styles.tag}>{over ? 'FULL TIME' : kind.name ? `LIVE · ${kind.name.toUpperCase()}` : 'LIVE SCOREBOARD'}</Text>
        {data.freshness ? <Text style={[styles.fresh, data.freshness.stale && { color: colors.warning }]}>{data.freshness.label} · {data.freshness.source}</Text> : null}
      </View>
      {match.status === 'upcoming' || match.status === 'scheduled' || (match.startsInSeconds ?? 0) > 0 && match.status !== 'live' ? (
        <View style={{ gap: spacing.s }}>
          {home && away ? (
            <View style={styles.teams}>
              <View style={styles.team}><Crest team={home} /><Text style={styles.name}>{home.name}</Text></View>
              <Text style={styles.sub}>v</Text>
              <View style={styles.team}><Crest team={away} /><Text style={styles.name}>{away.name}</Text></View>
            </View>
          ) : null}
          {data.match.lifecycle === 'delayed' || (data.match.overdueSec ?? 0) > 0 ? (
            <Text style={[styles.sub, { color: '#FB8C00' }]}>{tr('Delayed ·')} {lateBy(data.match.overdueSec)}</Text>
          ) : (
            <>
              <Text style={styles.sub}>{tr('Starts in')}</Text>
              <Countdown seconds={match.startsInSeconds ?? 0} />
            </>
          )}
          {kickoff(data.match.startTime) ? <Text style={styles.sub}>{kickoff(data.match.startTime)}</Text> : null}
        </View>
      ) : chase && batting && other && test && home && away ? (
        <TestHeader data={data} home={home} away={away} />
      ) : chase && batting && other ? (
        <View style={{ gap: spacing.s }}>
          <View style={[styles.hero, { borderColor: batting.color ?? colors.brand }]}>
            <View style={styles.heroHead}>
              <Crest team={batting} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name2}>{batting.name}</Text>
                <Text style={styles.sideTag}>{over ? 'INNINGS COMPLETE' : chasing ? 'BATTING · CHASING' : s!.innings ? `BATTING · INNINGS ${s!.innings}` : 'BATTING'}</Text>
              </View>
              {s!.target ? <View style={{ alignItems: 'flex-end' }}><Text style={styles.sideTag}>{tr('TARGET')}</Text><Text style={styles.boxValue}>{s!.target}</Text></View> : null}
            </View>
            <Text style={styles.huge}>{s!.runs}/{s!.wickets}</Text>
            <Text style={styles.sub}>{s!.oversDisplay}{kind.overs ? ` / ${kind.overs}` : ''} {tr('overs')}</Text>
          </View>
          {first && chasing ? (
            <View style={styles.prev}>
              <Text style={styles.sideTag}>{other.name.toUpperCase()} {tr('· INNINGS 1')}</Text>
              <Text style={styles.prevScore}>{first.runs}/{first.wickets} <Text style={styles.sub}>({Math.floor(first.legalBalls / 6)}.{first.legalBalls % 6} {tr('ov)')}</Text></Text>
            </View>
          ) : null}
        </View>
      ) : home && away ? (
        <View style={styles.teams}>
          <View style={styles.team}><Crest team={home} /><Text style={styles.name}>{home.name}</Text></View>
          <View style={{ alignItems: 'center' }}>
            <Text style={styles.big}>{score?.score?.home ?? 0} – {score?.score?.away ?? 0}</Text>
            <Text style={styles.sub}>{match.status === 'live' ? score?.clock : match.status === 'finished' ? 'Full time' : ''}</Text>
          </View>
          <View style={styles.team}><Crest team={away} /><Text style={styles.name}>{away.name}</Text></View>
        </View>
      ) : null}
      {s?.summary ? <Text style={[styles.summary, over && styles.result]}>{s.summary}</Text> : null}
      {!over && data.currentPlayers && match.status === 'live' && !live.batters.length && !live.bowler ? <Text style={styles.summary}>{tr('Waiting for the openers')}</Text> : null}
      {live.batters.length || live.bowler ? (
        <View style={styles.now}>
          <View style={styles.nowCol}>
            <Text style={styles.nowHead}>{teamName(live.bowlingTeamId ?? other?.teamId)} {tr('bowling')}</Text>
            {live.bowler ? (
              <View style={styles.nowRow}>
                <Text style={styles.nowName}>{live.bowler.displayName}</Text>
                <Text style={styles.nowFig}>{live.bowler.currentMatch?.wickets ?? 0}/{live.bowler.currentMatch?.runsConceded ?? 0} ({live.bowler.currentMatch?.oversDisplay ?? '0.0'})</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.nowCol}>
            <Text style={styles.nowHead}>{teamName(live.battingTeamId ?? batting?.teamId)} {tr('batting')}</Text>
            {live.batters.map(b => (
              <View key={b.playerId} style={styles.nowRow}>
                <Text style={[styles.nowName, b.isStriker && { color: '#00E0C7' }]}>{b.isStriker ? '● ' : ''}{b.displayName}</Text>
                <Text style={[styles.nowFig, b.isStriker && { color: '#00E0C7' }]}>{b.currentMatch?.runs ?? 0}* ({b.currentMatch?.balls ?? 0})</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {boxes.length ? (
        <View style={styles.boxes}>{boxes.map(([k, v, sub]) => <View key={k} style={styles.box}><Text style={styles.boxLabel}>{k}</Text><Text style={styles.boxValue}>{v}</Text>{sub ? <Text style={styles.boxSub}>{sub}</Text> : null}</View>)}</View>
      ) : null}
      {!over && s?.lastSixBalls?.length ? (
        <View style={styles.balls}><Text style={styles.sub}>{tr('This over')}</Text>{s.lastSixBalls.map((b, i) => <Ball key={i} v={b} />)}<View style={styles.next} /></View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  testBox: { gap: spacing.s, padding: spacing.m, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.void },
  testRow: { flexDirection: 'row', alignItems: 'center' },
  testTeam: { flex: 1, alignItems: 'center', gap: 6 },
  testRuns: { color: colors.textMuted, fontSize: sizes.xl, ...typography.mono },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.m },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.s, flexWrap: 'wrap' },
  tag: { color: colors.text, fontSize: sizes.xs, fontWeight: '700', letterSpacing: 0.6, borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3 },
  fresh: { color: colors.textMuted, fontSize: sizes.xs },
  teams: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.s },
  team: { flex: 1, alignItems: 'center', gap: 4 },
  crest: { width: 48, height: 48, borderRadius: 14, borderWidth: 1, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  crestText: { fontSize: sizes.s, fontWeight: '800' },
  name: { color: colors.text, fontSize: sizes.m, fontWeight: '700', textAlign: 'center' },
  sub: { color: colors.textMuted, fontSize: sizes.s, ...typography.mono },
  big: { color: colors.text, fontSize: 32, ...typography.mono },
  summary: { color: colors.textMuted, fontSize: sizes.s },
  result: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  hero: { gap: 4, padding: spacing.l, borderRadius: radius.md, borderWidth: 1.5, backgroundColor: colors.ink },
  heroHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  name2: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  huge: { color: colors.text, fontSize: 48, ...typography.mono },
  prev: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.m, paddingVertical: spacing.s, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  prevScore: { color: colors.text, fontSize: sizes.m, ...typography.mono },
  now: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.l, paddingTop: spacing.s, borderTopWidth: 1, borderTopColor: colors.border },
  nowCol: { flex: 1, gap: 3, minWidth: 0 },
  nowRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.s },
  nowName: { flexShrink: 1, color: colors.text, fontSize: sizes.s, fontWeight: '600' },
  nowFig: { flexShrink: 0, color: colors.text, fontSize: sizes.s, ...typography.mono },
  nowHead: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '700' },
  sides: { flexDirection: 'row', gap: spacing.m },
  side: { flex: 1, gap: 2, padding: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink },
  sideTag: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '700', letterSpacing: 0.5 },
  tick: { width: 72, alignItems: 'center', paddingVertical: spacing.s, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink },
  tickN: { color: colors.text, fontSize: sizes.xxl, ...typography.mono },
  tickL: { color: colors.textMuted, fontSize: 10, letterSpacing: 0.6 },
  boxes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  box: { flexGrow: 1, flexBasis: 100, backgroundColor: colors.void, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: 2 },
  boxSub: { color: colors.textMuted, fontSize: sizes.xs, ...typography.mono },
  boxLabel: { color: colors.textMuted, fontSize: sizes.xs },
  boxValue: { color: colors.text, fontSize: sizes.l, ...typography.mono },
  balls: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, flexWrap: 'wrap' },
  ball: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  ballText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  next: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.textDim },
});
