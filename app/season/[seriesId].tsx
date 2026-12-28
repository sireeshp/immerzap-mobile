/** A season: matches, points tables, teams and play-offs for one competition. */
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useRouteParams } from '@/components/sheetContext';
import { Tabs } from '@/components/layout';
import { Chip, Empty, Heading, Loading, Muted, Problem, Screen, Wrap, go } from '@/components/ui';
import { kickoff } from '@/match/time';
import { TeamBadge } from '@/season/Badge';
import { useSeason, type KnockoutRound, type SeriesFixture, type SeriesTable, type SeriesTeam } from '@/season/api';
import { colors, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

/** The server sends a score as text ("2-1") or as {home, away}: both read as words. */
function scoreText(f: SeriesFixture): string | undefined {
  const sc = f.score;
  if (!sc) return undefined;
  if (typeof sc === 'string') return sc;
  if (sc.home == null && sc.away == null) return undefined;
  return `${f.home?.shortName ?? f.home?.name ?? ''} ${sc.home ?? '–'} · ${f.away?.shortName ?? f.away?.name ?? ''} ${sc.away ?? '–'}`.trim();
}

function Fixture({ f }: { f: SeriesFixture }) {
  const live = f.status === 'live';
  const meta = [f.round ?? f.title, live ? 'LIVE' : kickoff(f.startsAt), f.venue].filter(Boolean).join(' · ');
  const line = f.result || scoreText(f);
  return (
    <Pressable accessibilityRole="button" onPress={() => go(`/match/${f.matchId}`)} style={styles.fx}>
      <View style={{ flex: 1, gap: 4 }}>
        {[f.home, f.away].map((t, i) => t ? (
          <View key={i} style={styles.row}><TeamBadge name={t.name} shortName={t.shortName} color={t.color} url={t.flagUrl ?? t.logoUrl} size={22} /><Text style={styles.name} numberOfLines={1}>{t.name}</Text></View>
        ) : null)}
        <Text style={[styles.meta, live && { color: colors.live }]} numberOfLines={2}>{line ? `${line} · ${meta}` : meta}</Text>
      </View>
      <Text style={styles.open}>{tr('Open')}</Text>
    </Pressable>
  );
}

function Group({ title, list }: { title: string; list?: SeriesFixture[] }) {
  if (!list?.length) return null;
  return <View style={{ gap: spacing.s }}><Text style={styles.head}>{title}</Text>{list.map(f => <Fixture key={f.matchId} f={f} />)}</View>;
}

function Table({ t }: { t: SeriesTable }) {
  // The full name when there is room; the short one on a narrow phone.
  const wide = useWindowDimensions().width >= 700;
  const cols = (t.columns ?? []).slice(0, 7);
  const cell = (r: NonNullable<SeriesTable['rows']>[number], k: string) => {
    const v = r[k] ?? r.stats?.[k];
    return v == null ? '' : typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(3) : String(v);
  };
  return (
    <View style={{ gap: spacing.xs }}>
      {t.name && t.name !== 'Table' ? <Text style={styles.head}>{t.name}</Text> : null}
      <View style={styles.tr}>
        <Text style={[styles.th, { flex: 3, textAlign: 'left' }]}>{tr('Team')}</Text>
        {cols.map(c => <Text key={c.key} style={styles.th}>{c.label ?? c.key}</Text>)}
        <Text style={styles.th}>{tr('Pts')}</Text>
      </View>
      {(t.rows ?? []).map(r => (
        <View key={r.teamId} style={[styles.tr, r.qualifies && { borderLeftColor: colors.brand, borderLeftWidth: 3 }]}>
          <View style={[styles.row, { flex: 3 }]}>
            <Text style={styles.pos}>{r.position}</Text>
            <TeamBadge name={r.name} shortName={r.shortName} color={r.color} url={r.logoUrl} size={20} />
            <Text style={styles.name} numberOfLines={1}>{wide ? r.name : (r.shortName ?? r.name)}</Text>
          </View>
          {cols.map(c => <Text key={c.key} style={styles.td}>{cell(r, c.key)}</Text>)}
          <Text style={[styles.td, { fontWeight: '800' }]}>{r.points ?? 0}</Text>
        </View>
      ))}
    </View>
  );
}

function Teams({ teams, sport }: { teams: SeriesTeam[]; sport?: string }) {
  return <View style={{ gap: spacing.s }}>{teams.map(t => (
    <Pressable key={t.teamId} accessibilityRole="button" onPress={() => go(t.rosterUrl ? `/team?url=${encodeURIComponent(t.rosterUrl)}&team=${encodeURIComponent(t.name)}` : `/team?sport=${encodeURIComponent(sport ?? '')}&team=${encodeURIComponent(t.name)}`)} style={styles.fx}><View style={styles.row}><TeamBadge name={t.name} shortName={t.shortName} color={t.color} url={t.logoUrl ?? t.flagUrl} size={34} /><Text style={styles.name}>{t.name}</Text></View><View style={{ flex: 1 }} /><Text style={styles.open}>{tr('Members')}</Text></Pressable>
  ))}</View>;
}

export default function SeasonScreen() {
  const { seriesId } = useRouteParams<{ seriesId: string }>();
  const q = useSeason(seriesId);
  const s = q.data;
  const fx = s?.fixtures ?? {};
  const knockout = (s?.knockout ?? []) as KnockoutRound[];
  const playoffs = s?.parts?.find(p => /play\s*offs?/i.test(p.part ?? p.name ?? '') && p.seriesId !== s.seriesId);
  const title = s?.competition ?? s?.name ?? 'Season';
  return (
    <Screen title={title}>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {s ? (
        <>
          <View style={{ gap: 2 }}>
            <Heading>{s.name}</Heading>
            <Muted>{[s.status === 'live' ? 'Live now' : s.status === 'upcoming' && s.startsOn ? `Starts ${kickoff(`${s.startsOn}T00:00:00Z`).split(',')[0]}` : s.status === 'completed' ? 'Finished' : '', s.teamCount ? `${s.teamCount} teams` : '', s.matchCount ? `${s.completedCount ?? 0} of ${s.matchCount} played` : ''].filter(Boolean).join(' · ')}</Muted>
            {s.headline ? <Text style={styles.name}>{s.headline}</Text> : null}
          </View>
          {s.parts && s.parts.length > 1 ? (
            <Wrap>{s.parts.map(p => <Chip key={p.seriesId} label={p.part ?? p.name ?? 'Part'} on={p.seriesId === s.seriesId} onPress={() => p.seriesId !== s.seriesId && go(`/season/${p.seriesId}`)} />)}</Wrap>
          ) : null}
          <Tabs tabs={[
            { id: 'matches', title: 'Matches', content: (fx.live?.length || fx.upcoming?.length || fx.past?.length) ? (
              <View style={{ gap: spacing.l }}><Group title={tr('Live')} list={fx.live} /><Group title={tr('Coming up')} list={fx.upcoming} /><Group title={tr('Results')} list={fx.past} /></View>
            ) : <Empty>{tr('No matches listed yet.')}</Empty> },
            (s.tables?.length ?? 0) > 0 && { id: 'table', title: 'Table', content: <View style={{ gap: spacing.l }}>{s.tables!.map((t, i) => <Table key={`${t.stageId}-${t.groupId}-${i}`} t={t} />)}</View> },
            (s.teams?.length ?? 0) > 0 && { id: 'teams', title: 'Teams', content: <Teams teams={s.teams!} sport={(s as { sport?: string }).sport} /> },
            (knockout.length > 0 || !!playoffs) && { id: 'playoffs', title: 'Play Offs', content: knockout.length ? (
              <View style={{ gap: spacing.l }}>{knockout.map((r, i) => <Group key={i} title={r.name ?? r.round ?? 'Round'} list={r.fixtures ?? r.matches} />)}</View>
            ) : <Pressable accessibilityRole="button" onPress={() => go(`/season/${playoffs!.seriesId}`)}><Text style={styles.open}>{tr('Open the play-offs')}</Text></Pressable> },
          ]} />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fx: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, padding: spacing.m, borderRadius: 12, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  name: { color: colors.text, fontWeight: '700', flexShrink: 1 },
  meta: { color: colors.textMuted, fontSize: 12 },
  open: { color: colors.brand, fontWeight: '700' },
  head: { color: colors.textMuted, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', fontSize: 12 },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 6, borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
  th: { flex: 1, color: colors.textMuted, fontSize: 11, fontWeight: '800', textAlign: 'center' },
  td: { flex: 1, color: colors.text, fontSize: 13, textAlign: 'center' },
  pos: { color: colors.textMuted, width: 16, fontSize: 12 },
});
