/**
 * The person-specific rows a betting container lists under `panels` (my picks, friends, community, leaderboard, my bets, balance).
 * Each is fetched from its own `dataUrl` and drawn by what it returns, so a server that adds or drops one needs no change here.
 */
import { useQuery } from '@tanstack/react-query';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { go, Loading } from '@/components/ui';
import { cash, compact } from '@/play/cash';
import { useExperience } from '@/play/betMode';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { ServerPanel } from '@/types/content';
import { Box, LeaderRow } from './parts';
import type { Challenge, Community, Leader, Wallet } from './api';
import { tr } from '@/i18n/tr';

/** Where "see all" goes, by what the panel reads. */
const WHERE: [RegExp, string][] = [
  [/^\/predictions\/summary/, '/betting/bets'], [/^\/predictions\/challenges/, '/predict/challenges'], [/^\/predictions\/community/, '/predict/community'],
  [/^\/predictions\/leaderboard/, '/predict/leaderboard'], [/^\/betting\/bets/, '/betting/bets'], [/^\/betting\/wallet/, '/betting/wallet'],
];
const where = (url: string) => WHERE.find(([re]) => re.test(url))?.[1];
const rows = <T,>(d: any, key: string): T[] => (Array.isArray(d) ? d : Array.isArray(d?.items) ? d.items : Array.isArray(d?.[key]) ? d[key] : []);

function Body({ url, d }: { url: string; d: any }) {
  if (/^\/predictions\/summary/.test(url)) {
    const cell = (label: string, v: unknown) => <View style={styles.cell}><Text style={styles.tile} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{String(v ?? 0)}</Text><Text style={styles.small}>{label}</Text></View>;
    return <View style={styles.stats}>{cell('points', compact(Number(d.totalPoints ?? 0)))}{cell('correct', d.correct)}{cell('streak', d.streak)}{cell('pending', d.pending)}</View>;
  }
  if (/^\/predictions\/leaderboard/.test(url)) return <View style={{ gap: 6 }}>{rows<Leader>(d, 'items').slice(0, 5).map(l => <LeaderRow key={l.userId} l={l} />)}</View>;
  if (/^\/predictions\/challenges/.test(url)) {
    const list = rows<Challenge>(d, 'challenges').filter(c => c.status === 'pending');
    return list.length ? <View style={{ gap: 6 }}>{list.slice(0, 3).map(c => <Text key={c.challengeId} style={styles.line} numberOfLines={2}>{c.question}</Text>)}</View> : <Text style={styles.small}>{tr('No challenges waiting.')}</Text>;
  }
  if (/^\/predictions\/community/.test(url)) {
    const list = rows<Community>(d, 'predictions');
    return list.length ? <View style={{ gap: 6 }}>{list.slice(0, 3).map(c => <Text key={c.predictionId} style={styles.line} numberOfLines={2}>{c.question}</Text>)}</View> : <Text style={styles.small}>{tr('Nothing yet.')}</Text>;
  }
  if (/^\/betting\/wallet/.test(url)) {
    const w = d as Wallet;
    return <Text style={styles.big}>{w.balance?.formatted ?? (w.balance?.amountMinor != null ? cash(w.balance.amountMinor, w.balance.currency ?? 'USD') : `${(w.balance?.available ?? 0).toLocaleString()} ${w.balance?.unit ?? 'pts'}`)}</Text>;
  }
  if (/^\/betting\/bets/.test(url)) {
    const list = rows<{ betId: string; selections?: { label: string; match: string }[]; stakeMinorUnits?: number; currency?: string }>(d, 'bets');
    return list.length ? <View style={{ gap: 6 }}>{list.slice(0, 3).map(b => <Text key={b.betId} style={styles.line} numberOfLines={1}>{b.selections?.[0]?.label} · {b.selections?.[0]?.match}</Text>)}</View> : <Text style={styles.small}>{tr('No open picks.')}</Text>;
  }
  return null;
}

function Panel({ p }: { p: ServerPanel }) {
  const q = useQuery({ queryKey: ['predictions', 'panel', p.dataUrl], queryFn: () => api<any>(p.dataUrl), retry: false, refetchInterval: 30_000 });
  const to = where(p.dataUrl);
  // A panel the server lists but this app has no drawing for, or one that fails, is left out rather than shown broken.
  if (q.isError || (q.data && !Body({ url: p.dataUrl, d: q.data }))) return null;
  return (
    <Box>
      <View style={styles.top}>
        <Text style={styles.h}>{p.title}</Text>
        {to ? <Pressable accessibilityRole="link" onPress={() => go(to)}><Text style={styles.more}>{tr('See all')}</Text></Pressable> : null}
      </View>
      {q.isLoading ? <Loading /> : q.data ? <Body url={p.dataUrl} d={q.data} /> : null}
    </Box>
  );
}

export function ServerPanels({ panels }: { panels?: ServerPanel[] }) {
  const { signedIn } = useSession();
  const exp = useExperience();
  if (!signedIn || !panels?.length || exp.legacy) return null;
  return <View style={{ gap: spacing.m }}>{[...panels].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)).map(p => <Panel key={p.moduleId} p={p} />)}</View>;
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  h: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  more: { color: colors.brand, fontSize: sizes.s, fontWeight: '700' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  line: { color: colors.text, fontSize: sizes.s },
  stats: { flexDirection: 'row', gap: spacing.s },
  cell: { flex: 1, backgroundColor: colors.ink, borderRadius: radius.md, padding: spacing.m, gap: 2 },
  tile: { color: colors.text, fontSize: sizes.l, ...typography.mono },
  big: { color: colors.text, fontSize: sizes.xl, ...typography.mono },
});
