import { tr } from '@/i18n/tr';
/**
 * Bet or Predict, from `GET /betting/experience`. The server says which one this person
 * gets (real money, or free picks that earn points) and every word that changes with it.
 * A server without the route keeps the earlier play-chip betting, worded as before.
 */
import { useQuery } from '@tanstack/react-query';
import { api, ApiError } from '@/api/http';
import { useSession } from '@/state/session';

export interface Labels {
  mode: string; tab: string; title: string; slip: string; history: string; review: string; place: string;
  stake: string; return: string; receiptTitle: string; pending: string; won: string; lost: string;
  walletTitle: string; unit: string; emptyHistory: string;
}

export interface Experience {
  mode: 'bet' | 'predict' | 'off';
  money: boolean;
  labels: Labels;
  stakeInput: boolean;
  showOdds: boolean;
  rewardPoints: number;
  eligible: boolean;
  state: 'ok' | 'action_needed' | 'restricted' | 'off';
  needs?: 'sign_in' | 'verify_age' | 'verify_identity' | 'self_excluded' | null;
  message?: string;
  canPredict: boolean;
  endpoints: Record<string, string>;
  wallet?: { kind: 'cash'; balanceMinorUnits: number; currency: string } | { kind: 'points'; balance: number };
  /** v2: what the server allows; a missing key means allowed. */
  capabilities?: Record<string, boolean>;
  contractEndpoints?: Record<string, string>;
  disclosure?: { text: string; action?: { label: string; screenId?: string } } | null;
  restriction?: { reasonCode?: string; message?: string };
  enabled?: boolean;
  /** True when the server has no such route and this is the earlier behaviour. */
  legacy?: boolean;
}

export const LEGACY: Experience = {
  mode: 'bet', money: false, stakeInput: true, showOdds: true, rewardPoints: 0, eligible: true, state: 'ok', canPredict: true, legacy: true,
  labels: {
    // Until the server says otherwise the words are Predict: free picks, never betting.
    mode: 'bet', tab: 'Predict', title: 'Predict', slip: 'Your pick', history: 'My picks', review: 'Review pick', place: 'Lock pick',
    stake: 'Points', return: 'If correct', receiptTitle: 'Your pick is locked', pending: 'Result pending', won: 'Correct', lost: 'Not this time',
    walletTitle: 'Points', unit: 'points', emptyHistory: 'No picks yet',
  },
  endpoints: { slip: '/betting/bets', history: '/betting/bets' },
};

export function useExperience(): Experience {
  const { signedIn } = useSession();
  const exp = useQuery({
    queryKey: ['betting', 'experience', signedIn],
    queryFn: async () => {
      try {
        return await api<Experience>('/betting/experience');
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return LEGACY;
        throw e;
      }
    },
    staleTime: 60_000,
  });
  return exp.data ?? LEGACY;
}

/** The mode a match card carries for people it does not know yet; the person's own answer wins. */
export const isPredict = (e: Experience) => e.mode === 'predict';

/** What a card's `info.betting` says about its match's id for picks, streams and alerts. */
export const matchIdOf = (info?: { betting?: { matchId?: string } }, fallback?: string) => info?.betting?.matchId ?? fallback ?? '';

export interface Pick {
  pickId: string; betId?: string; status: 'open' | 'won' | 'lost' | 'void'; result: 'pending' | 'correct' | 'missed' | 'void';
  matchId: string; match: string; market: string; label: string; selectionId: string; rewardPoints: number;
  pointsEarned: number; earn?: { locked?: boolean; reason?: string }; shieldUsed: boolean; early?: boolean; lockedAt?: string; lockAt?: string; changed?: boolean;
}

export interface PredictSummary {
  totalPoints: number; correct: number; wrong: number; streak: number; shields: number;
  badges: string[]; badge: string | null; pending: number; results: number;
}

export const usePredictSummary = (enabled: boolean) =>
  useQuery({ queryKey: ['predictions', 'summary'], queryFn: () => api<PredictSummary>('/predictions/summary'), enabled });

/** The words for what happened to a pick or bet, in the server's own labels. */
export function resultWords(labels: Labels, result: string): string {
  if (result === 'correct' || result === 'won') return labels.won;
  if (result === 'missed' || result === 'lost') return labels.lost;
  if (result === 'void') return tr('Void');
  return labels.pending;
}
