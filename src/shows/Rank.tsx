/** Rank Points, league and the ladder for a ranked game, from `GET /game-shows/{gameId}/rank`. */
import { useQuery } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { tr } from '@/i18n/tr';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { useSession } from '@/state/session';
import { enc } from '@/social/api';

export interface Rank {
  gameId: string; points: number; league: string; leagueIndex: number; matches: number; nextLeague?: string | null; nextAt?: number | null;
  leagues: string[]; starts: number[]; board: { rank: number; userId?: string; name?: string; points: number }[];
}
export const RANKED_GAMES = ['majority_trap', 'invisible_hand'];

export function useRank(gameId: string, enabled = true) {
  const { signedIn } = useSession();
  return useQuery({ queryKey: ['show-rank', gameId], queryFn: () => api<Rank>(`/game-shows/${enc(gameId)}/rank`), enabled: enabled && signedIn && RANKED_GAMES.includes(gameId), retry: false });
}

export function RankCard({ rank, title, ladder = true }: { rank: Rank; title?: string; ladder?: boolean }) {
  const { user } = useSession();
  const next = rank.nextAt ?? null;
  const from = rank.starts[rank.leagueIndex] ?? 0;
  const pct = next ? Math.max(0, Math.min(1, (rank.points - from) / Math.max(1, next - from))) : 1;
  return (
    <View style={s.card}>
      {title ? <Text style={s.kicker}>{title.toUpperCase()}</Text> : null}
      <Text style={s.league}>{rank.league.toUpperCase()}</Text>
      <Text style={s.points}>{rank.points} <Text style={s.hint}>{tr('Rank Points')}</Text></Text>
      <View style={s.track}><View style={[s.fill, { width: `${Math.round(pct * 100)}%` }]} /></View>
      <Text style={s.hint}>{next && rank.nextLeague ? `${next - rank.points} ${tr('to')} ${rank.nextLeague}` : tr('Top league')} · {rank.matches} {tr('ranked matches')}</Text>
      {rank.matches < 10 ? <Text style={s.note}>{tr('First 10 ranked matches: no losses.')} {rank.matches}/10 {tr('played.')}</Text> : null}
      <Text style={s.hint}>{tr('Rank Points only come from Ranked public matches with no AI. You never drop below the league you reached this season.')}</Text>
      {ladder ? (
        <View style={{ gap: 6 }}>
          <Text style={s.kicker}>{tr('LEAGUE LADDER')}</Text>
          {rank.leagues.map((l, i) => (
            <View key={l} style={[s.rung, i === rank.leagueIndex && s.rungOn]}>
              <View style={[s.dot, i <= rank.leagueIndex && { backgroundColor: colors.win, borderColor: colors.win }]} />
              <Text style={[s.bold, { flex: 1 }]}>{l}</Text>
              <Text style={s.hint}>{i === rank.leagueIndex ? tr('You are here') : i < rank.leagueIndex ? tr('Passed') : `${rank.starts[i]} ${tr('pts')}`}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {rank.board.length ? (
        <View style={{ gap: 4 }}>
          <Text style={s.kicker}>{tr('TOP PLAYERS')}</Text>
          {rank.board.slice(0, 10).map(r => (
            <View key={r.rank} style={s.rung}><Text style={s.rank}>{r.rank}</Text><Text style={[s.bold, { flex: 1 }]}>{r.name ?? tr('Player')}{r.userId && r.userId === user?.userId ? ` (${tr('you')})` : ''}</Text><Text style={s.bold}>{r.points}</Text></View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, backgroundColor: colors.surface, padding: spacing.l, gap: 8 },
  kicker: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '900', letterSpacing: 1.5 },
  league: { color: colors.text, fontSize: 34, fontWeight: '900' },
  points: { color: colors.win, fontSize: sizes.xl, fontWeight: '900' },
  hint: { color: colors.textMuted, fontSize: sizes.s, fontWeight: '500' },
  note: { color: colors.warning, fontSize: sizes.s, fontWeight: '700' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.borderHi, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: colors.win },
  rung: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.md },
  rungOn: { borderWidth: 1, borderColor: colors.win, backgroundColor: `${colors.win}12` },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.borderHi },
  bold: { color: colors.text, fontWeight: '800', fontSize: sizes.m },
  rank: { color: colors.textDim, width: 20, fontWeight: '800' },
});
