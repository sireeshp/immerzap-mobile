/** The AI match host's shapes (`/match-host`). */
export interface HostMatch { matchId: string; sport: string; home: string; away: string; simulated: boolean }
export interface HostOptions { languages: string[]; paces: string[]; voice: boolean; answerSeconds: number; maxDelaySeconds: number }

export interface Turn {
  seq: number; type: 'prediction' | 'quiz' | 'insight' | 'reaction'; slot: string; zone?: string | null;
  text: string; options: string[]; points: number; yourAnswer: number | null; secondsLeft: number;
  correct?: number | null; void?: boolean; audioUrl?: string | null;
  games?: string[]; leaderboard?: boolean;
  moment?: { clipUrl?: string; videoUrl?: string; title?: string };
  products?: { placementId: string; productId?: string | null; creative?: unknown }[];
}

export interface HostSession {
  sessionId: string; code: string; status: string; channel: string; watchCode: string | null;
  match: { sport: string; home: string; away: string; clock: string; finished: boolean; simulated: boolean; score: Score };
  you: { language: string; delaySeconds: number; isHost: boolean; fantasy?: { name?: string; points: number } };
  turns: Turn[];
  standings: { rank: number; userId: string; name: string; points: number }[];
  playerCount: number; refreshSec: number;
}

interface Score { home: number; away: number; wickets?: { home: number; away: number } }

/** "2 - 1" for football, "54/3 - 12/0" for cricket. */
export const hostScore = ({ home, away, wickets }: Score) =>
  wickets ? `${home}/${wickets.home} - ${away}/${wickets.away}` : `${home} - ${away}`;

const NAMES: Record<string, string> = {
  en: 'English', hi: 'हिन्दी', ta: 'தமிழ்', te: 'తెలుగు', mr: 'मराठी', bn: 'বাংলা', ar: 'العربية',
  es: 'Español', pt: 'Português', fr: 'Français', de: 'Deutsch', it: 'Italiano', ja: '日本語', ko: '한국어', zh: '中文',
};
export const languageName = (code: string) => NAMES[code] ?? code.toUpperCase();
