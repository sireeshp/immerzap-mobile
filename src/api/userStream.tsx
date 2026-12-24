/**
 * The person's own live line (`GET /betting/me/stream`): a bet or pick settled, points or a badge earned, a friend's challenge, the wallet moved.
 * Each event refreshes what it touches and says one short thing; nothing here decides a result, the server does.
 */
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useFeatureOn } from '@/api/gate';
import { useExperience } from '@/play/betMode';
import { useSession } from '@/state/session';
import { openStream, type SseEvent } from './sse';
import { showToast } from './toast';

interface Envelope { eventId?: string; eventType?: string; sequence?: number; payload?: Record<string, any> }

const KEYS: Record<string, string[][]> = {
  'bet.accepted': [['betting']], 'bet.settled': [['betting']], 'bet.refunded': [['betting']], 'bet.rejected': [['betting']],
  'wallet.updated': [['betting']], 'reward.credited': [['betting'], ['predictions']],
  'prediction.settled': [['predictions'], ['betting']], 'badge.unlocked': [['predictions']], 'shield.upgraded': [['predictions']],
  'challenge.received': [['predictions']], 'challenge.accepted': [['predictions']], 'challenge.expired': [['predictions']],
  'leaderboard.updated': [['predictions']], 'eligibility.changed': [['betting'], ['access']], 'approval.updated': [['approvals']],
};

const points = (r?: { value?: number }) => (r?.value ? ` +${r.value} pts` : '');

/** What to say about an event, and where tapping it goes; null for the ones that only refresh. */
export function sayEvent(type: string, p: Record<string, any> = {}): { text: string; to?: string; tone: 'good' | 'bad' | 'info' } | null {
  switch (type) {
    case 'prediction.settled':
      return p.result === 'correct' ? { text: `Correct!${points(p.reward)}`, to: '/betting/bets', tone: 'good' }
        : p.result === 'void' ? { text: 'A pick was voided', to: '/betting/bets', tone: 'info' } : { text: 'Not this time', to: '/betting/bets', tone: 'bad' };
    case 'bet.settled': return { text: p.result === 'won' || p.status === 'won' ? 'You won a bet' : 'A bet was settled', to: '/betting/bets', tone: p.result === 'won' || p.status === 'won' ? 'good' : 'info' };
    case 'bet.refunded': return { text: 'A bet was refunded', to: '/betting/bets', tone: 'info' };
    case 'bet.rejected': return { text: p.message ?? 'A bet was not accepted', to: '/betting/bets', tone: 'bad' };
    case 'reward.credited': return { text: `Reward credited${points(p.reward ?? p)}`, to: '/betting/wallet', tone: 'good' };
    case 'badge.unlocked': return { text: `Badge unlocked${p.name ? `: ${p.name}` : ''}`, to: '/predict/achievements', tone: 'good' };
    case 'shield.upgraded': return { text: 'Your shield was upgraded', to: '/predict/achievements', tone: 'good' };
    case 'challenge.received': return { text: `${p.createdByName ?? 'A friend'} challenged you`, to: '/predict/challenges', tone: 'info' };
    case 'challenge.accepted': return { text: 'A friend took your challenge', to: '/predict/challenges', tone: 'info' };
    default: return null;
  }
}

export function handleUserEvent(client: QueryClient, e: SseEvent, seen: Set<string>): Envelope | null {
  let env: Envelope;
  try { env = JSON.parse(e.data); } catch { return null; }
  const type = env.eventType ?? e.event;
  // Replays after a reconnect carry events we already applied.
  if (env.eventId) { if (seen.has(env.eventId)) return null; seen.add(env.eventId); if (seen.size > 200) seen.delete(seen.values().next().value as string); }
  for (const queryKey of KEYS[type] ?? []) client.invalidateQueries({ queryKey });
  const say = sayEvent(type, env.payload);
  if (say) showToast(say.text, say.to, say.tone);
  return env;
}

export function UserStream() {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const on = useFeatureOn('betting');
  const exp = useExperience();
  const live = signedIn && on && exp.mode !== 'off' && !exp.legacy && exp.enabled !== false;
  useEffect(() => {
    if (!live) return;
    const seen = new Set<string>();
    return openStream(exp.contractEndpoints?.userStream ?? '/betting/me/stream', { onEvent: e => { handleUserEvent(client, e, seen); } });
  }, [live, client, exp.contractEndpoints?.userStream]);
  return null;
}
