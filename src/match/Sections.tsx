/** The parts of a match the server lists under `sections`: players, stats, charts, timeline, Ask AI and my picks. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from '@/api/http';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { go, Loading, Muted, Problem, Windowed } from '@/components/ui';
import { resultWords, useExperience, type Pick } from '@/play/betMode';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { ChartView } from './Charts';
import { atCrease } from './crease';
import { askAbout } from './Chat';
import type { Chart, Chat, Comparison, MatchExperience, Player, StatGroup, TimelineEvent } from './api';
import { isInPlay, isOver, useResource } from './api';
import { tr } from '@/i18n/tr';

const card = { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s } as const;

export function AtTheCrease({ data }: { data: MatchExperience }) {
  const rows = atCrease(data).batters;
  if (!rows.length) return null;
  return (
    <View style={card}>
      <Text style={styles.h}>{tr('At the crease')}</Text>
      {rows.map(p => {
        const m = p.currentMatch;
        return (
          <View key={p.playerId} style={[styles.crease, p.isStriker && styles.creaseOn]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.td}>{p.displayName}{p.isStriker ? <Text style={styles.onStrike}>  {tr('ON STRIKE')}</Text> : null}</Text>
              <Text style={styles.muted}>{m?.fours ?? 0} {tr('fours ·')} {m?.sixes ?? 0} {tr('sixes · strike rate')} {m?.strikeRate ?? 0}</Text>
            </View>
            <Text style={styles.score}>{m?.runs ?? 0}{p.isStriker ? '*' : ''} ({m?.balls ?? 0})</Text>
          </View>
        );
      })}
    </View>
  );
}

export function Timeline({ data, limit }: { data: MatchExperience; limit?: number }) {
  const t = useResource<{ events: TimelineEvent[] }>(data.resources.timeline, 'timeline', data.revision);
  const events = (t.data?.events ?? []).slice(0, limit ?? 50);
  return (
    <View style={card}>
      <Text style={styles.h}>{limit ? 'Latest' : 'Timeline'}</Text>
      {t.isLoading ? <Loading /> : null}
      <Windowed items={events} step={25} gap={spacing.s} noun="events" render={e => (
        <View key={e.eventId} style={styles.event}>
          <Text style={styles.over}>{e.overDisplay ?? ''}</Text>
          <View style={[styles.ball, e.isWicket ? styles.ballW : e.runs === 6 ? styles.ball6 : e.runs === 4 ? styles.ball4 : null]}>
            <Text style={styles.ballText}>{e.isWicket ? 'W' : e.runs ?? 0}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.td}>{e.commentary ?? e.eventType}</Text>
            {e.scoreAfter ? <Text style={styles.muted}>{e.scoreAfter.runs}/{e.scoreAfter.wickets}</Text> : null}
          </View>
        </View>
      )} />
    </View>
  );
}

/** The server's charts; `show` picks which of them (the wicket chart has its own tab). */
export function Charts({ data, show }: { data: MatchExperience; show?: (c: Chart) => boolean }) {
  const c = useResource<{ charts: Chart[] }>(data.resources.charts, 'charts', data.revision);
  return <View style={{ gap: spacing.m }}>{c.isLoading ? <Loading /> : null}{c.data?.charts.filter(ch => (show ? show(ch) : true)).map(ch => <ChartView key={ch.chartId} chart={ch} />)}</View>;
}

/** A player's photo or initials; a tap opens their profile when the server has one. */
function Face({ x, color, size }: { x: Player; color?: string; size: number }) {
  const face = <PlayerAvatar name={x.displayName} url={x.imageUrl} color={color ?? x.avatar?.color} initials={x.avatar?.initials} size={size} />;
  return x.profileId ? <Pressable accessibilityRole="button" accessibilityLabel={`${x.displayName} profile`} onPress={() => go(`/player/${encodeURIComponent(x.profileId!)}`)}>{face}</Pressable> : face;
}

export function Players({ data }: { data: MatchExperience }) {
  const p = useResource<{ players: Player[] }>(data.resources.players, 'players', data.revision);
  const name = (id: string) => data.match.teams.find(t => t.teamId === id)?.shortName ?? '';
  const upcoming = !isInPlay(data.match.status) && !isOver(data.match.status);
  if (upcoming) {
    return (
      <View style={card}>
        <Text style={styles.h}>{tr('Lineups')}</Text>
        {p.isLoading ? <Loading /> : null}
        {!p.isLoading && !p.data?.players.length ? <Muted>{tr('Lineups arrive before the start.')}</Muted> : null}
        <View style={{ flexDirection: 'row', gap: spacing.l, flexWrap: 'wrap' }}>
          {data.match.teams.map(t => (
            <View key={t.teamId} style={{ flex: 1, flexBasis: 200, gap: 2 }}>
              <Text style={styles.td}>{t.name}</Text>
              {p.data?.players.filter(x => x.teamId === t.teamId).map((x, i) => (
                <View key={x.playerId} style={styles.tr}><View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.s, flex: 1 }}><Face x={x} color={t.color} size={26} /><Text style={styles.muted}>{i + 1} · {x.displayName}</Text></View><Text style={styles.muted}>{x.role ?? ''}</Text></View>
              ))}
            </View>
          ))}
        </View>
      </View>
    );
  }
  // Live: per team, batters (runs, balls, 4s, 6s, SR) then bowlers (overs, runs, wickets), like a scorecard; anyone with no figures yet is listed under "Squad".
  const cm = (x: Player) => (x.currentMatch ?? {}) as Record<string, number | undefined>;
  const f = (n: number | undefined, d = 0) => (n == null ? '–' : d ? n.toFixed(d) : String(n));
  const cm2 = (x: Player) => (x.currentMatch ?? {}) as { dismissal?: string | null; maidens?: number; battingOrder?: number; oversDisplay?: string };
  // One set of column widths for the heading and every row, so the numbers line up and names get the rest of the width.
  const BAT = [34, 30, 26, 26, 52];
  const BOWL = [38, 26, 34, 26];
  const cells = (vals: string[], w: number[], strong?: boolean) => vals.map((v, i) => <Text key={i} style={[strong ? styles.muted : styles.td, { width: w[i], textAlign: 'right', fontSize: sizes.s }, strong && { fontSize: sizes.xs }]}>{v}</Text>);
  const batting = data.scoreboard?.battingTeamId;
  return (
    <View style={card}>
      <Text style={styles.h}>{tr('Players')}</Text>
      {p.isLoading ? <Loading /> : null}
      {data.match.teams.map(t => {
        const all = (p.data?.players ?? []).filter(x => x.teamId === t.teamId);
        // Batting order comes from the server (or its battingOrder numbers); a side with neither keeps the order it was sent in.
        const status = (x: Player) => x.battingStatus;
        // "At the crease" means the server's status; without one, an active player counts only on the side that is batting.
        const at = (x: Player) => (status(x) ? status(x) === 'at_crease' : !!x.isActive && x.teamId === batting);
        const batted = (x: Player) => (status(x) ? status(x) !== 'yet_to_bat' : cm(x).balls != null);
        const bats = all.filter(batted).filter(x => cm(x).balls != null || at(x)).sort((x, y) => (cm2(x).battingOrder ?? 99) - (cm2(y).battingOrder ?? 99));
        const bowls = all.filter(x => cm(x).runsConceded != null);
        const yet = all.filter(x => status(x) === 'yet_to_bat' && !bowls.includes(x));
        const rest = all.filter(x => !bats.includes(x) && !bowls.includes(x) && !yet.includes(x));
        return (
          <View key={t.teamId} style={{ gap: spacing.s }}>
            <Text style={styles.td}>{t.name}</Text>
            {bats.length ? <View style={styles.tr}><Text style={[styles.muted, { flex: 1 }]}>{tr('Batting')}</Text>{cells(['R', 'B', '4s', '6s', 'SR'], BAT, true)}</View> : null}
            {bats.map(x => (
              <View key={x.playerId} style={styles.tr}>
                <Face x={x} color={t.color} size={28} />
                <View style={{ flex: 1, minWidth: 0, marginLeft: spacing.s }}>
                  <Text style={styles.td} numberOfLines={1}>{x.displayName}{x.isCaptain ? ' (C)' : ''}{at(x) ? ' *' : ''}</Text>
                  <Text style={styles.muted} numberOfLines={1}>{at(x) ? 'batting' : status(x) === 'out' ? (cm2(x).dismissal || 'out') : status(x) === 'done' ? 'not out' : x.role}</Text>
                </View>
                {cells([f(cm(x).runs), f(cm(x).balls), f(cm(x).fours), f(cm(x).sixes), f(cm(x).strikeRate, 2)], BAT)}
              </View>
            ))}
            {bowls.length ? <View style={styles.tr}><Text style={[styles.muted, { flex: 1 }]}>{tr('Bowling')}</Text>{cells(['O', 'M', 'R', 'W'], BOWL, true)}</View> : null}
            {bowls.map(x => (
              <View key={x.playerId} style={styles.tr}>
                <Face x={x} color={t.color} size={28} />
                <View style={{ flex: 1, minWidth: 0, marginLeft: spacing.s }}><Text style={styles.td} numberOfLines={1}>{x.displayName}</Text></View>
                {cells([cm2(x).oversDisplay ?? '–', f(cm2(x).maidens), f(cm(x).runsConceded), f(cm(x).wickets)], BOWL)}
              </View>
            ))}
            {yet.length ? <Text style={styles.muted}>{tr('Yet to bat:')} {yet.map(x => x.displayName).join(' · ')}</Text> : null}
            {rest.length ? <Text style={styles.muted}>{tr('Squad:')} {rest.map(x => x.displayName).join(' · ')}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

/** Two players side by side: the server sends the pairs and their numbers; any sport. */
export function Compare({ data }: { data: MatchExperience }) {
  const cmp = useResource<{ items: Comparison[] }>(data.resources.comparisons, 'comparisons', data.revision);
  const pl = useResource<{ players: Player[] }>(data.resources.players, 'players', data.revision);
  const [i, setI] = useState(0);
  const items = cmp.data?.items ?? [];
  if (!items.length) return null;
  const who = (id: string) => pl.data?.players.find(x => x.playerId === id)?.displayName ?? id;
  const c = items[Math.min(i, items.length - 1)]!;
  const [a, b] = c.playerIds;
  const two = c.playerIds.length >= 2;
  const title = (x: Comparison) => x.playerIds.length >= 2 ? `${who(x.playerIds[0]!)} v ${who(x.playerIds[1]!)}` : (x.filters?.window ? `${words(x.comparisonType.replace(/_/g, ' '))} · ${x.filters.window}` : words(x.comparisonType.replace(/_/g, ' ')));
  const all = Object.entries(c.statistics as Record<string, unknown>);
  // Numbers and text show as pairs or lines; a list of rows (such as over-by-over runs) shows as its own table.
  const stats = all.filter(([, v]) => typeof v === 'number' || typeof v === 'string') as [string, number | string][];
  const tables = all.filter(([, v]) => Array.isArray(v)) as [string, Record<string, unknown>[]][];
  const num = (v: unknown) => (typeof v === 'number' ? v : 0);
  const pairs = stats.filter(([k]) => k.endsWith('Left')).map(([k, v]) => [k.slice(0, -4), num(v), num((c.statistics as Record<string, unknown>)[k.slice(0, -4) + 'Right'])] as const);
  const rest = stats.filter(([k]) => !k.endsWith('Left') && !k.endsWith('Right'));
  const words = (k: string) => k.replace(/([A-Z])/g, ' $1').toLowerCase();
  return (
    <View style={[card, { borderColor: '#A56BFF' }]}>
      <Text style={styles.h}>{tr('Player comparison')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.s }}>
        {items.map((x, n) => <Pressable key={x.comparisonId} accessibilityRole="button" style={[styles.cmpChip, n === i && { backgroundColor: '#7B4DFF', borderColor: '#7B4DFF' }]} onPress={() => setI(n)}><Text style={styles.cmpChipText}>{title(x)}</Text></Pressable>)}
      </ScrollView>
      {pairs.map(([k, l, r]) => {
        const top = Math.max(1, l, r);
        return (
          <View key={k} style={{ gap: 4 }}>
            <View style={styles.tr}><Text style={styles.muted}>{who(a ?? '')} · {words(k)}</Text><Text style={styles.td}>{l}</Text></View>
            <View style={styles.track}><View style={{ width: `${(l / top) * 100}%`, height: 6, borderRadius: 3, backgroundColor: '#7B4DFF' }} /></View>
            <View style={styles.tr}><Text style={styles.muted}>{who(b ?? '')} · {words(k)}</Text><Text style={styles.td}>{r}</Text></View>
            <View style={styles.track}><View style={{ width: `${(r / top) * 100}%`, height: 6, borderRadius: 3, backgroundColor: colors.brand }} /></View>
          </View>
        );
      })}
      {tables.map(([k, rows]) => (
        <View key={k} style={{ gap: 4 }}>
          {rows.map((row, n) => (
            <View key={n} style={styles.tr}>
              <Text style={[styles.muted, { flex: 2 }]}>{String(row.label ?? row.team ?? n + 1)}</Text>
              <Text style={styles.td}>{Object.entries(row).filter(([f, v]) => typeof v === 'number' && f !== 'label').map(([f, v]) => `${v} ${words(f)}`).join(' · ')}</Text>
            </View>
          ))}
        </View>
      ))}
      {rest.map(([k, v]) => <View key={k} style={styles.tr}><Text style={styles.muted}>{words(k)}</Text><Text style={styles.td}>{v}</Text></View>)}
      {c.sampleWarning ? <Text style={styles.muted}>{c.sampleWarning}</Text> : null}
      <Text style={styles.muted}>{tr('History: Cricsheet (cricsheet.org)')}</Text>
      <Pressable accessibilityRole="button" style={styles.ask} onPress={() => askAbout(two ? `Compare ${who(a!)} and ${who(b!)}` : `Compare ${title(c)}`)}><Text style={styles.askText}>{tr('Ask AI about this matchup')}</Text></Pressable>
    </View>
  );
}

export function Stats({ data }: { data: MatchExperience }) {
  const s = useResource<{ groups: StatGroup[] }>(data.resources.statistics, 'stats', data.revision);
  const [l, r] = [data.match.teams.find(t => t.side === 'home'), data.match.teams.find(t => t.side === 'away')];
  return (
    <View style={{ gap: spacing.m }}>
      {s.isLoading ? <Loading /> : null}
      {s.data?.groups.map(g => (
        <View key={g.groupId} style={card}>
          <Text style={styles.h}>{g.title}</Text>
          {g.metrics?.map(m => {
            const total = Math.max(1, m.left + m.right);
            return (
              <View key={m.key} style={{ gap: 4 }}>
                <View style={styles.tr}><Text style={styles.td}>{m.left}</Text><Text style={styles.muted}>{m.label}</Text><Text style={styles.td}>{m.right}</Text></View>
                <View style={styles.bar}><View style={{ flex: m.left / total || 0.0001, backgroundColor: l?.color ?? colors.brand }} /><View style={{ flex: m.right / total || 0.0001, backgroundColor: r?.color ?? colors.live }} /></View>
              </View>
            );
          })}
          {g.teams?.map(t => (
            <View key={t.teamId} style={styles.tr}><Text style={styles.td}>{data.match.teams.find(x => x.teamId === t.teamId)?.name}</Text><Text style={styles.td}>{t.results.join(' ')}</Text></View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function MyPicks({ data }: { data: MatchExperience }) {
  const exp = useExperience();
  const { signedIn } = useSession();
  const picks = useQuery({ queryKey: ['predictions', 'history', data.matchId], queryFn: () => api<{ items: Pick[] }>(`/predictions?matchId=${enc(data.matchId)}`).then(r => ({ ...r, items: (r.items ?? []).filter(p => p.matchId === data.matchId) })), enabled: signedIn && exp.mode === 'predict', retry: false });
  return (
    <View style={card}>
      <Text style={styles.h}>{exp.labels.history}</Text>
      {picks.isLoading ? <Loading /> : null}
      <Problem error={picks.error} />
      {!signedIn ? <Muted>{tr('Sign in to see your')} {exp.labels.history.toLowerCase()}.</Muted> : null}
      {picks.data && !picks.data.items.length ? <Muted>{exp.labels.emptyHistory}</Muted> : null}
      {picks.data ? <Windowed items={picks.data.items} step={25} noun="picks" render={p => (
        <View key={p.pickId} style={styles.tr}><View style={{ flex: 1 }}><Text style={styles.td}>{p.label}</Text><Text style={styles.muted}>{p.market}</Text></View><Text style={styles.muted}>{resultWords(exp.labels, p.result)}</Text></View>
      )} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cmpChip: { borderWidth: 1, borderColor: colors.border, borderRadius: 99, paddingHorizontal: spacing.m, paddingVertical: 6 },
  cmpChipText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  ask: { minHeight: 46, borderRadius: radius.md, backgroundColor: '#7B4DFF', alignItems: 'center', justifyContent: 'center' },
  askText: { color: colors.text, fontWeight: '800', fontSize: sizes.m },
  crease: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, padding: spacing.m, borderRadius: radius.md, backgroundColor: colors.ink, borderWidth: 1, borderColor: colors.border },
  creaseOn: { borderColor: colors.brand, borderWidth: 2 },
  onStrike: { color: colors.live, fontSize: sizes.xs, fontWeight: '800' },
  score: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  ball: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.border },
  ball4: { backgroundColor: 'rgba(91,139,255,.2)', borderColor: '#5B8BFF' },
  ball6: { backgroundColor: 'rgba(0,200,83,.18)', borderColor: '#00C853' },
  ballW: { backgroundColor: 'rgba(255,59,87,.2)', borderColor: '#FF3B57' },
  ballText: { color: colors.text, fontSize: sizes.xs, fontWeight: '800' },
  h: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  tr: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, paddingVertical: 4, justifyContent: 'space-between' },
  th: { flex: 1, color: colors.textMuted, fontSize: sizes.xs, letterSpacing: 0.6 },
  td: { flex: 1, color: colors.text, fontSize: sizes.s },
  muted: { color: colors.textMuted, fontSize: sizes.xs },
  event: { flexDirection: 'row', gap: spacing.m, alignItems: 'flex-start', paddingVertical: 4 },
  over: { width: 40, color: colors.brand, fontSize: sizes.s, ...typography.mono },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand, marginTop: 5 },
  bar: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.border },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  chip: { borderWidth: 1, borderColor: colors.predict, borderRadius: radius.md, paddingHorizontal: spacing.m, paddingVertical: spacing.s },
  chipText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  answer: { backgroundColor: colors.void, borderRadius: radius.md, padding: spacing.m, gap: spacing.s },
  input: { backgroundColor: colors.void, color: colors.text, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.m, fontSize: sizes.m },
  send: { backgroundColor: colors.brand, borderRadius: radius.md, alignItems: 'center', paddingVertical: spacing.m },
  sendText: { color: colors.textInverse, fontWeight: '800', fontSize: sizes.m },
});
