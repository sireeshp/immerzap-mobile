/** Small helpers the match-scoped feature screens share: the match's phase (before / during / after), its AI rooms, and honest "when it opens" wording. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Muted } from '@/components/ui';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';

export type Phase = 'before' | 'during' | 'after';
export interface AiRoomRow { roomId: string; name?: string; tagline?: string; members?: number; maxMembers?: number; code?: string; ai?: boolean; status?: string }
interface PlayBlock { guide?: { phase?: Phase }; aiRooms?: AiRoomRow[] }

/** The match's phase and its AI rooms, from the Play block (public, no sign-in needed). */
export const useMatchPlay = (matchId?: string) =>
  useQuery({ queryKey: ['feature', 'play', matchId], enabled: !!matchId, retry: false, staleTime: 15_000, refetchInterval: 30_000, queryFn: () => api<PlayBlock>(`/sports/matches/${enc(matchId!)}/play`) });

export const humanize = (s: string) => s.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase());

/** One sentence per phase, so an empty screen says whether it is early, on, or over. */
export const whenText = (phase: Phase | undefined, words: { before: string; during: string; after: string }) =>
  phase ? tr(words[phase]) : '';

export const NeedMatch = () => <Muted>{tr('Open this from a match to use it.')}</Muted>;
