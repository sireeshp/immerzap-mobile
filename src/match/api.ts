import type { ContentItem } from '@/types/content';
/** One match as the sports engine describes it (`GET /sports/matches/{id}/experience`) and the pieces behind its sections. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { enc } from '@/social/api';
import type { Experience } from '@/play/betMode';
import { streamState } from './stream';

export interface Team { teamId: string; side: 'home' | 'away'; name: string; shortName: string; color?: string; logoUrl?: string | null; flagUrl?: string | null }
export interface Innings { runs: number; wickets: number; legalBalls: number }
export interface Scoreboard {
  innings?: number; battingTeamId?: string; runs?: number; wickets?: number; oversDisplay?: string; target?: number;
  runsRequired?: number; ballsRemaining?: number; currentRunRate?: number; requiredRunRate?: number; summary?: string;
  lastSixBalls?: string[]; firstInnings?: Innings; partnership?: { runs: number; balls: number };
}
export interface Player {
  playerId: string; displayName: string; teamId: string; imageUrl?: string | null; profileId?: string; avatar?: { initials?: string; color?: string }; role?: string; isActive?: boolean; isStriker?: boolean;
  currentMatch?: { runs?: number; balls?: number; fours?: number; sixes?: number; strikeRate?: number; status?: string; dismissal?: string | null; maidens?: number; battingOrder?: number; bowlingOrder?: number; oversDisplay?: string; runsConceded?: number; wickets?: number };
  /** at_crease | yet_to_bat | out | done: the server also sends players in batting order. */
  battingStatus?: string; canPredictRuns?: boolean; isCaptain?: boolean;
}
export interface Selection { selectionId: string; label: string; odds: number; american?: string; probability?: number }
export interface LockOption { text: string; at: string; available: boolean }
/** The server's lifecycle says how far a match is; "finished" is only one of the words for over (it also sends completed, settled, abandoned...). */
export const isOver = (status?: string) => ['finished', 'completed', 'result_pending', 'settled', 'corrected', 'abandoned', 'cancelled'].includes(status ?? '');
export const isInPlay = (status?: string) => ['live', 'paused', 'innings_break', 'rain_delay', 'interrupted'].includes(status ?? '');

/** What this viewer earns on a question: a free viewer may still pick for fun at 0 points; `upgrade` is the server's card for a paid plan or the Season Pass. */
export interface Earn {
  points: number; normalPoints: number; locked: boolean; reason?: string;
  upgrade?: { title: string; body?: string; button?: string; requiredPlanName?: string; priceMinorUnits?: number; currency?: string; action?: { type?: string; route?: string; planId?: string; passId?: string }; passButton?: string; passAction?: { route?: string; passId?: string } };
}
export interface Market { earn?: Earn; marketKey: string; name: string; event?: string; suspended: boolean; kind?: string; flash?: boolean; group?: string | { id?: string; label?: string }; groupLabel?: string; selections: Selection[]; lockOptions: LockOption[] }
/** The server's per-sport screen: which tabs this match has, in order, and the words for its periods and score. */
export interface MatchLayout {
  sport?: string; family?: 'cricket' | 'football' | 'basketball' | 'tennis' | 'esports' | 'other';
  tabs: { id: string; label: string; kind?: string; resource?: string | null; order?: number }[];
  vocabulary?: { clockLabel?: string; momentumUnit?: string; periodName?: string; periodPlural?: string; scoreLabel?: string; playerOfMatch?: string; leaderLabel?: string; game?: string };
  flash?: { enabled?: boolean; title?: string }; matchup?: { enabled?: boolean; primaryRole?: string; secondaryRole?: string }; breaks?: { lifecycles?: string[]; bannerTitle?: string };
  headline?: { kind?: 'ball_strip' | 'score_clock' | 'set_score' | 'series_score'; source?: string; note?: string };
}
export interface MatchStream {
  kind: 'immerzap' | 'embed'; id: string; title?: string; language?: string; attribution?: string;
  by?: { name?: string; platform?: string; official?: boolean };
  embed?: { type?: 'twitch' | 'youtube'; playerUrl?: string; pageUrl?: string; needsParent?: boolean };
  watch?: { tokenUrl?: string; detailUrl?: string };
  /** The channel's own page, and the address the server says to open it by. */
  url?: string; openUrl?: string; source?: string;
}
export interface MatchExperience {
  matchId: string; revision: number;
  experience: Experience & { layout?: MatchLayout; esports?: MatchExperience['esports'] };
  /** Open picks on this match; 0 means no Flash Predict or momentum. */
  openSelectionCount?: number;
  ads?: { rotateSec?: number; slots?: { slot: 'below_scoreboard' | 'below_picks' | string; card: ContentItem }[] };
  streams?: { items?: MatchStream[]; url?: string };
  esports?: { bestOf?: number; score?: { home?: number; away?: number }; rescheduled?: boolean; games?: { position: number; label: string; status?: string; winner?: 'home' | 'away' | null; winnerName?: string | null; lengthSec?: number | null; beginAt?: string | null }[] };
  match: { sport: string; startTime?: string; lifecycle?: string; overdueSec?: number; title: string; competition?: string; status: string; startsInSeconds?: number; venue?: { name?: string }; teams: Team[]; conditions?: { pitch?: string; weather?: string; temperatureC?: number }; viewers?: number };
  scoreboard?: Scoreboard;
  currentPlayers?: { strikerId?: string; nonStrikerId?: string; bowlerId?: string; players: Player[] };
  video?: { companion?: { enabled?: boolean; label?: string; note?: string; delay?: { min?: number; max?: number; currentSec?: number } }; available: boolean; status?: string; playbackUrl?: string; canFullscreen?: boolean; latencyMs?: number };
  sections: { id: string; label: string; enabled: boolean }[];
  aiSummary?: { title: string; summary: string };
  /** Live feed health: `message` says how old the last update is; picks are paused while `predictionsPaused`. */
  feed?: { status: 'ok' | 'delayed' | 'stalled' | string; ageSec?: number | null; lastUpdateAt?: string | null; message?: string | null; reason?: string | null; predictionsPaused?: boolean };
  phase?: { label?: string };
  freshness?: { label: string; source: string; stale: boolean; feedAgeSec?: number | null; quickMarketsPaused?: boolean };
  markets: Market[];
  resources: Record<string, string>;
  realtime?: { kind?: string; url?: string; fallbackRefreshSec?: number };
}

export function useMatchExperience(matchId: string) {
  return useQuery({
    queryKey: ['match', matchId, 'experience'],
    queryFn: async () => {
      const d = await api<MatchExperience & { layout?: MatchLayout }>(`/sports/matches/${enc(matchId)}/experience`);
      // The server puts the layout (and esports block) beside `experience`; the screen reads it from inside.
      if (d.experience && !d.experience.layout && d.layout) d.experience = { ...d.experience, layout: d.layout };
      if (d.experience && !d.experience.esports && d.esports) d.experience = { ...d.experience, esports: d.esports };
      return d;
    },
    // The server's own fallback rhythm; a finished match stops asking.
    // While the stream is up it says when to look again; the timer is only a net under it.
    refetchInterval: q => (isOver(q.state.data?.match.status) ? false : ((q.state.data?.realtime?.fallbackRefreshSec ?? 5) * (streamState(matchId) === 'live' ? 6 : 1)) * 1000),
    // A page built ahead of time has no match yet.
    enabled: !!matchId && !matchId.startsWith('['),
    retry: false,
  });
}

export const useResource = <T,>(path: string | undefined, key: string, revision?: number) =>
  useQuery({ queryKey: ['match', key, path, revision], queryFn: () => api<T>(path!), enabled: !!path });

export interface Chart {
  chartId: string; type: 'line' | 'bar' | string; title: string; subtitle?: string;
  xAxis?: { key: string; label?: string }; yAxis?: { label?: string }; series?: { key: string; label?: string; color?: string }[]; data: Record<string, number | string>[];
}
export interface TimelineEvent { eventId: string; eventType: string; overDisplay?: string; commentary?: string; runs?: number; isWicket?: boolean; scoreAfter?: { runs: number; wickets: number } }
export interface StatGroup { groupId: string; title: string; comparison?: { leftTeamId: string; rightTeamId: string }; metrics?: { key: string; label: string; left: number; right: number }[]; teams?: { teamId: string; results: string[] }[] }
export interface Chat { messageId: string; answer: string; sources?: { label: string }[]; attachments?: { type: string; chartId?: string }[]; followUpQuestions?: string[]; asOf?: string; notice?: string }
export interface Insight { id: string; title: string; description: string; chartId?: string; source?: string }
export interface Insights { title?: string; summary?: string; insights: Insight[]; suggestedQuestions?: { id: string; text: string }[] }
export interface Comparison { comparisonId: string; comparisonType: string; playerIds: string[]; statistics: Record<string, unknown>; sampleWarning?: string | null; filters?: Record<string, string> }

/** A full scorecard, innings by innings, as the server sends it (cricket today; the parts are all optional). */
export interface ScorecardBatter { playerId: string; displayName: string; status?: 'batting' | 'out' | 'not_out' | 'dnb'; dismissal?: string | null; runs?: number; balls?: number; fours?: number; sixes?: number; strikeRate?: number; isStriker?: boolean; isCaptain?: boolean; isKeeper?: boolean }
export interface ScorecardBowler { playerId: string; displayName: string; oversDisplay?: string; maidens?: number; runs?: number; wickets?: number; economy?: number }
export interface ScorecardInnings {
  inningsNo: number; isCurrent?: boolean; teamName?: string; teamId: string; runs?: number; wickets?: number; oversDisplay?: string; runRate?: number;
  extras?: { total?: number; wides?: number; noBalls?: number; byes?: number; legByes?: number; penalty?: number };
  batting?: ScorecardBatter[]; yetToBat?: { playerId: string; displayName: string }[];
  fallOfWickets?: { wicket: number; runs: number; displayName?: string; oversDisplay?: string }[];
  bowling?: ScorecardBowler[];
}
export interface Scorecard { innings: ScorecardInnings[]; toss?: { winnerTeamId?: string; decision?: string } | null; venue?: string | { name?: string; city?: string } | null; result?: string | null; source?: string }

/** Same-ball comparison of the two innings (`resources.ballComparison`). */
export interface BallPoint { ball: number; over: string; overNumber?: number; home: { runs: number; wkts: number } | null; away: { runs: number; wkts: number } | null }
export interface BallNow { ball?: number; over?: string; difference?: number; text?: string }
export interface BallComparison {
  sides: { side: 'home' | 'away'; teamId: string; name: string; color?: string }[];
  series: BallPoint[]; overEnds?: { over: number; side: string; runs: number; wickets: number }[]; now?: BallNow; target?: number; maxOvers?: number;
}
/** Phase-by-phase read of each side, a projection and short notes (`resources.analysis`). */
export interface Analysis {
  phases?: { side: string; teamId: string; name: string; phases: { phase: string; fromOver: number; toOver: number; complete: boolean; runs: number; wickets: number; runRate: number }[] }[];
  projection?: { runs?: number; low?: number; high?: number; atCurrentRate?: number } | null;
  partnership?: Record<string, unknown> | null; lastFiveOvers?: Record<string, unknown> | null; wicketsFallen?: number;
  insights?: string[]; now?: BallNow;
}
/** Players' numbers across the current series (`resources.seriesStats`). */
export interface SeriesLeader { playerId: string; displayName: string; side?: string; role?: string; matches?: number; runs?: number; balls?: number; strikeRate?: number; wickets?: number; economy?: number; overs?: string | number }
export interface SeriesStats {
  matches?: number; series?: string;
  leaders?: Record<string, SeriesLeader[]>; teamForm?: { teamId: string; name: string; results: string[] }[];
}

/** The AI's short read of each over (`resources.overSummaries`), newest first. */
export interface OverSummary { over: number; inningsNo?: number; teamId?: string; runs?: number; wickets?: number; score?: string; summary?: string; highlights?: string[]; phase?: string; inProgress?: boolean; teamName?: string; tokens?: string[] }
export interface OverSummaries { overs: OverSummary[]; asOf?: string; source?: string; notice?: string }
