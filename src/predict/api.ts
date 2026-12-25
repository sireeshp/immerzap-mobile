/** Predict as the backend contract has it: challenges, community questions, leaderboard, achievements and the wallet. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { useExperience, type Experience } from '@/play/betMode';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';

export interface Option { optionId: string; label: string; participantCount?: number; percentage?: number }
export interface Challenge {
  challengeId: string; predictionId: string; matchId?: string; createdBy?: string; createdByName?: string; question: string; options: Option[];
  status: 'pending' | 'accepted' | 'declined' | 'expired'; expiresAt?: string; participantCount?: number; actions?: string[];
}
export interface Community {
  predictionId: string; creatorId?: string; creatorName?: string; matchId?: string; question: string; options: Option[]; status: string;
  visibility?: string; moderationStatus?: string; participantCount?: number; reward?: { type: string; value: number };
  myOptionId?: string | null; answer?: { optionId: string }; share?: { deepLink?: string };
  templateId?: string; parameters?: Record<string, unknown>;
}
export interface Leader { rank: number; userId: string; displayName: string; avatarUrl?: string | null; points: number; correctPicks?: number; streak?: number; isCurrentUser?: boolean }
export interface Board { title?: string; scope?: string; period?: string; endsAt?: string; items: Leader[]; me?: Leader | null }
export interface Badge { badgeId: string; name: string; description?: string; rarity?: string; color?: string; status: 'unlocked' | 'in_progress' | 'locked'; progress?: { current: number; target: number }; earnedAt?: string }
export interface Shield { shieldId: string; name: string; tier?: string; color?: string; status: 'active' | 'earned' }
export interface Achievements { badges: Badge[]; shields: Shield[]; nextAchievement?: { id: string; name: string; progress: { current: number; target: number } }; protection?: { available: number; max: number } }
export interface Transaction { transactionId: string; type: string; direction: 'in' | 'out' | string; value?: number; amountMinor?: number; description?: string; status?: string; createdAt: string }
export interface Wallet {
  walletId?: string; type: 'points' | 'money';
  balance: { available?: number; pending?: number; unit?: string; amountMinor?: number; currency?: string; formatted?: string };
  transactions: Transaction[]; pagination?: { nextCursor?: string | null; hasMore?: boolean };
}
export interface Friend { userId: string; displayName: string; avatarUrl?: string | null; presence?: string; isWatching?: boolean; canInvite?: boolean; sharedPredictions?: number }
export interface Social { friends: Friend[]; items: Challenge[] }
export interface Sentiment { revealed: boolean; totalParticipants: number; friendsParticipating?: number; distribution?: Option[]; visibility?: string }
export interface Template {
  templateId: string; title: string; questionPattern: string; requiresPlayer?: boolean; requiresThreshold?: boolean; requiresTeam?: boolean; thresholdChoices?: number[]; thresholdChoicesBySide?: { home?: number[]; away?: number[] };
}
export interface Templates { sport: string; templates: Template[]; visibilityOptions: string[]; freeTextEnabled?: boolean; moderationRequired?: boolean }

/** Predict-only things show when the server says this person has them; an older server or Bet mode shows nothing. */
export const can = (exp: Experience, key: string) => !exp.legacy && exp.mode === 'predict' && exp.capabilities?.[key] === true;
export function useCan(key: string) { return can(useExperience(), key); }

const list = <T,>(d: unknown, ...keys: string[]): T[] => {
  if (Array.isArray(d)) return d as T[];
  const o = (d ?? {}) as Record<string, unknown>;
  for (const k of ['items', ...keys]) if (Array.isArray(o[k])) return o[k] as T[];
  return [];
};

function useSigned<T>(key: unknown[], path: string, enabled = true, refetchInterval?: number) {
  const { signedIn } = useSession();
  return useQuery({ queryKey: ['predictions', ...key], queryFn: () => api<T>(path), enabled: signedIn && enabled, refetchInterval, retry: false });
}

export const useChallenges = () => {
  const q = useSigned<unknown>(['challenges'], '/predictions/challenges');
  return { ...q, data: q.data ? list<Challenge>(q.data, 'challenges') : undefined };
};
export const useCommunity = (scope: 'community' | 'mine', matchId?: string, enabled = true) => {
  const q = useSigned<unknown>(['community', scope, matchId ?? ''], `/predictions/community?scope=${scope}${matchId ? `&matchId=${enc(matchId)}` : ''}`, enabled);
  return { ...q, data: q.data ? list<Community>(q.data, 'predictions') : undefined };
};
export const useBoard = (scope: 'friends' | 'global', period: 'daily' | 'weekly' | 'all') =>
  useSigned<Board>(['board', scope, period], `/predictions/leaderboard?scope=${scope}&period=${period}`);
export const useAchievements = () => useSigned<Achievements>(['achievements'], '/predictions/achievements');
export const useWalletQuery = () => {
  const { signedIn } = useSession();
  return useQuery({ queryKey: ['betting', 'wallet'], queryFn: () => api<Wallet>('/betting/wallet'), enabled: signedIn, retry: false });
};
export const useSocial = (matchId: string, on: boolean) => useSigned<Social>(['social', matchId], `/predictions/matches/${enc(matchId)}/social`, on && !!matchId && !matchId.startsWith('['));
export const useSentiment = (matchId: string, predictionId: string, on: boolean) =>
  useSigned<Sentiment>(['sentiment', matchId, predictionId], `/predictions/matches/${enc(matchId)}/sentiment?predictionId=${enc(predictionId)}`, on);
// With a match, the server leaves out what is already running there for this person.
export const useTemplates = (sport: string, matchId?: string) => useSigned<Templates>(['templates', sport, matchId ?? ''], `/predictions/templates?sport=${enc(sport)}${matchId ? `&matchId=${enc(matchId)}` : ''}`, !!sport);

export const answerCommunity = (id: string, optionId: string) => api<unknown>(`/predictions/community/${enc(id)}/answer`, { body: { optionId } });
export const acceptChallenge = (id: string, optionId: string) => api<unknown>(`/predictions/challenges/${enc(id)}/accept`, { body: { optionId } });
export const declineChallenge = (id: string) => api<unknown>(`/predictions/challenges/${enc(id)}/decline`, { body: {} });
export const createCommunity = (body: Record<string, unknown>) => api<Community>('/predictions/community', { body });
