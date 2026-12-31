/** Fantasy, as the API sends it now: unversioned `/fantasy/...`, teams and contests by id. */
export interface Side { id: string; name: string; short?: string; color?: string }
export interface FantasyMatch {
  matchId: string; sport: string; league?: string; title?: string; startsAt: string; home: Side; away: Side;
  locked: boolean; finished: boolean; status?: string; contests?: number;
}
export interface Constraints { size: number; budget: number; max_per_team: number; roles: Record<string, [number, number]>; captainMultiplier?: number; viceCaptainMultiplier?: number; maxBackups?: number }
export interface Player { id: string; name: string; image?: string | null; side: 'home' | 'away'; role: string; credits: number | null; playing: boolean; unavailable: boolean; reason?: string; points?: number | null; selectedByPct?: number }
export interface FantasyDetail extends FantasyMatch { constraints: Constraints; playersAnnounced: boolean; lineupConfirmed: boolean; note?: string; lockedNote?: string; actions?: FantasyAction[]; players: Player[] }
export interface FantasyAction { actionId: string; label: string; type?: string; method?: string; route?: string }
export interface Team { teamId: string; matchId: string; name?: string | null; number?: number; players: string[]; captain?: string; viceCaptain?: string; credits?: number; backups?: string[]; points?: number }
export interface Contest {
  contestId: string; matchId: string; name: string; kind: string; currency: string; entryFee: number; maxEntries: number; entries: number; spotsLeft: number;
  prizePool: number; beginner?: boolean; beginnerNote?: string | null; status: string; locked?: boolean; owner?: boolean | null; official?: boolean; code?: string; startsAt?: string;
}
export interface Standings { contest: Contest; locked: boolean; final: boolean; entries: number; standings: { rank: number; entryId: string; user: string; team?: string; points: number; prize: number; me: boolean }[] }
export interface MyEntry { entryId: string; contestId: string; contest: string; matchId: string; teamName?: string; status: string; points?: number; rank?: number; prize: number; currency: string }

/** "Australia v New Zealand". */
export const fixture = (m: Pick<FantasyMatch, 'home' | 'away' | 'title'>) => (m.home && m.away ? `${m.home.name} v ${m.away.name}` : m.title ?? 'Match');

/** Locks in 40 min / Live / Finished, from the start time the server sent. */
export function whenWords(m: FantasyMatch, now = Date.now()): string {
  if (m.finished || m.status === 'finished') return 'Finished';
  if (m.status === 'live') return 'Live';
  const left = Math.round((new Date(m.startsAt).getTime() - now) / 60000);
  if (m.locked || left <= 0) return 'Live';
  if (left < 60) return `Locks in ${left} min`;
  const h = Math.floor(left / 60);
  return h < 24 ? `Locks in ${h} h${left % 60 ? ` ${left % 60} min` : ''}` : new Date(m.startsAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
