/** League of Legends history (Oracle's Elixir): shared pieces for the leagues, game, player, team and head-to-head screens. */
import { useQuery } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { go, Muted } from '@/components/ui';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export const CREDIT = "Data: Oracle's Elixir (oracleselixir.com)";
const BASE = '/stats/esports/lol';
const e = encodeURIComponent;

export const lolPath = {
  home: () => '/esports/lol',
  league: (k: string, year?: string) => `/esports/lol/league/${e(k)}${year ? `?year=${e(year)}` : ''}`,
  game: (id: string) => `/esports/lol/game/${e(id)}`,
  player: (id: string) => `/esports/lol/player/${e(id)}`,
  team: (k: string) => `/esports/lol/team/${e(k)}`,
  versus: (a: string, b: string) => `/esports/lol/versus?a=${e(a)}&b=${e(b)}`,
};
export const open = (p: string) => go(p);

/** One read from the history store; public, so it works signed out. */
export function useLol<T>(key: unknown[], path: string | null) {
  return useQuery({ queryKey: ['lol', ...key], enabled: !!path, staleTime: 5 * 60_000, queryFn: () => api<T>(`${BASE}${path}`) });
}

export interface LeagueRow { key: string; league: string; games: number; latest: string; seasons: { year: string; games: number }[] }
export interface GameRow {
  gameId: string; date: string; league: string; leagueKey?: string; year: string; split?: string; patch?: string; playoffs?: boolean; game?: number;
  blue: string; blueKey: string; red: string; redKey: string; blueKills?: number; redKills?: number; winner?: 'blue' | 'red' | null; seconds?: number; complete?: boolean;
}
export interface TeamSide { team: string; teamId?: string; side: string; kills: number; deaths: number; assists: number; totalgold: number; towers: number; dragons: number; barons: number; heralds: number; inhibitors: number; firstblood: number; result: number; bans?: string }
export interface GamePlayer {
  playerId: string; name: string; position: string; champion: string; side: 'blue' | 'red'; team: string; teamKey: string;
  kills: number; deaths: number; assists: number; cs: number; gold: number; damage: number; vision: number; won: boolean;
  kda?: number; killParticipation?: number; csPerMin?: number; goldPerMin?: number; damagePerMin?: number; visionPerMin?: number;
}
export interface GameDetail extends GameRow { teams: { blue: TeamSide; red: TeamSide }; players: GamePlayer[]; attribution?: string }
export interface Rollup { games: number; wins?: number; winRate?: number; kills?: number; deaths?: number; assists?: number; kda?: number; killParticipation?: number; csPerMin?: number; goldPerMin?: number; damagePerMin?: number; visionPerMin?: number }
export interface PlayerProfile { playerId: string; name: string; position?: string; lastTeam?: string; lastLeague?: string; firstDate?: string; lastDate?: string; career: Rollup; seasons: (Rollup & { year: string; league: string; split?: string; teams?: string })[] }
export interface PlayerGame extends Rollup {
  gameId: string; date: string; champion: string; league: string; year: string; split?: string; opp: string; oppKey: string; team: string; teamKey: string; won: boolean; seconds: number; side: string;
  kills: number; deaths: number; assists: number; cs: number; gold: number; damage: number; position?: string;
}
export interface PlayerForm extends Rollup { form: string; last: number; champions?: string[] }
export interface TeamPage { team: string; teamKey: string; firstDate?: string; lastDate?: string; lastLeague?: string; seasons: { year: string; league: string; team: string; games: number; wins: number; kills: number; deaths: number; seconds: number }[] }
export interface TeamGame { date: string; gameId: string; league: string; year: string; opp: string; oppKey: string; won: boolean; kills: number; deaths: number; seconds: number; side?: string }
export interface TeamForm { teamKey: string; form: string; last: number; recent: TeamGame[] }
export interface Versus { a: string; b: string; played: number; aWins: number; bWins: number; recent: GameRow[] & { winnerKey?: string }[] }

export const clock = (s?: number) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '');
export const num = (n?: number | null, d = 0) => (n == null ? '–' : n.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d }));
export const pct = (n?: number | null) => (n == null ? '–' : `${num(n, 1)}%`);

/** The credit line every history screen carries. */
export function Credit() {
  return <Text style={s.credit} accessibilityRole="text">{tr(CREDIT)}</Text>;
}

/** W/L letters, newest first, as small coloured squares. */
export function FormDots({ form }: { form?: string }) {
  if (!form) return null;
  return (
    <View style={s.dots} accessibilityLabel={form.split('').map(c => (c === 'W' ? tr('win') : tr('loss'))).join(', ')}>
      {form.split('').map((c, i) => (
        <View key={i} style={[s.dot, { backgroundColor: c === 'W' ? colors.win : colors.loss }]}><Text style={s.dotText}>{c}</Text></View>
      ))}
    </View>
  );
}

/** A grid of labelled numbers. */
export function Stats({ rows }: { rows: [string, string][] }) {
  return (
    <View style={s.grid}>
      {rows.map(([k, v]) => (
        <View key={k} style={s.cell}><Text style={s.value}>{v}</Text><Muted>{tr(k)}</Muted></View>
      ))}
    </View>
  );
}

export function rollupStats(r?: Rollup): [string, string][] {
  if (!r) return [];
  return [
    ['Games', num(r.games)], ['Win rate', pct(r.winRate)], ['KDA', num(r.kda, 2)], ['Kill part.', pct(r.killParticipation)],
    ['CS / min', num(r.csPerMin, 2)], ['Gold / min', num(r.goldPerMin)], ['Damage / min', num(r.damagePerMin)], ['Vision / min', num(r.visionPerMin, 2)],
  ];
}

export const s = StyleSheet.create({
  credit: { ...typography.body, color: colors.textDim, fontSize: sizes.s, textAlign: 'center', paddingVertical: spacing.l },
  dots: { flexDirection: 'row', gap: spacing.xs },
  dot: { width: 24, height: 24, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  dotText: { ...typography.mono, color: colors.textInverse, fontSize: sizes.s },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  cell: { flexGrow: 1, flexBasis: '22%', minWidth: 90, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.m, gap: 2 },
  value: { ...typography.mono, color: colors.text, fontSize: sizes.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  score: { ...typography.mono, color: colors.text, fontSize: sizes.xxl },
  team: { ...typography.title, color: colors.text, fontSize: sizes.l },
  side: { ...typography.eyebrow, color: colors.textDim, fontSize: sizes.xs },
  table: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  tr: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, paddingVertical: spacing.s, paddingHorizontal: spacing.m, borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  td: { ...typography.body, color: colors.text, fontSize: sizes.s },
});
