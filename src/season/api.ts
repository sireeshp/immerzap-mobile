/** A competition's season: series list, one part with its tables, teams and fixtures. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';

export interface SeriesTeam { rosterUrl?: string; teamId: string; name: string; shortName?: string; color?: string; logoUrl?: string | null; flagUrl?: string | null }
export interface SeriesFixture {
  matchId: string; title?: string; startsAt?: string; status?: string; lifecycle?: string; round?: string | null; venue?: string | null;
  score?: string | { home?: string | number | null; away?: string | number | null } | null; result?: string | null; home?: SeriesTeam; away?: SeriesTeam;
}
export interface TableRow { teamId: string; name: string; shortName?: string; color?: string; logoUrl?: string | null; position?: number; qualifies?: boolean; points?: number; form?: string[]; stats?: Record<string, number | string | null>; [k: string]: unknown }
export interface SeriesTable { stageId?: string; stageName?: string; groupId?: string; name?: string; columns?: { key: string; label?: string }[]; rows?: TableRow[] }
export interface KnockoutRound { name?: string; round?: string; fixtures?: SeriesFixture[]; matches?: SeriesFixture[] }
export interface SeriesItem {
  seriesId: string; name: string; competition?: string; part?: string; season?: string; status?: string; startsOn?: string; endsOn?: string; teamCount?: number; matchCount?: number; completedCount?: number; nextMatch?: SeriesFixture | null;
}
export interface SeriesPart { seriesId: string; name?: string; part?: string }
export interface Season extends SeriesItem {
  headline?: string | null; teams?: SeriesTeam[]; tables?: SeriesTable[]; knockout?: KnockoutRound[] | null; parts?: SeriesPart[];
  fixtures?: { live?: SeriesFixture[]; upcoming?: SeriesFixture[]; past?: SeriesFixture[] };
}

const enc = encodeURIComponent;
export const useSeriesList = (sport = 'cricket') =>
  useQuery({ queryKey: ['season', 'list', sport], queryFn: () => api<{ items: SeriesItem[] }>(`/sports/series?sport=${enc(sport)}`), staleTime: 60_000 });
export const useSeason = (id?: string) =>
  useQuery({ queryKey: ['season', id], enabled: !!id, queryFn: () => api<Season>(`/sports/series/${enc(id!)}`), staleTime: 30_000, refetchInterval: q => (q.state.data?.fixtures?.live?.length ? 20_000 : false) });

/** One card per competition, in the order the server listed them. */
export function byCompetition(items: SeriesItem[]): { competition: string; parts: SeriesItem[] }[] {
  const out: { competition: string; parts: SeriesItem[] }[] = [];
  for (const s of items) {
    const key = s.competition ?? s.name;
    const hit = out.find(g => g.competition === key);
    if (hit) hit.parts.push(s); else out.push({ competition: key, parts: [s] });
  }
  return out;
}
