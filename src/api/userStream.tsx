/**
 * The person's own live line (`GET /betting/me/stream`): a bet or pick settled, points or a badge earned, a friend's challenge, the wallet moved.
 * Each event refreshes what it touches and says one short thing; nothing here decides a result, the server does.
 */
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useFeatureOn } from '@/api/gate';
import { useExperience } from '@/play/betMode';
import { useSession } from '@/state/session';
import { api } from './http';
import { openStream, type SseEvent } from './sse';
import { showToast } from './toast';
import { showMoment } from './moments';

interface Envelope { eventId?: string; eventType?: string; sequence?: number; payload?: Record<string, any> }

const KEYS: Record<string, string[][]> = {
  'bet.accepted': [['betting']], 'bet.settled': [['betting']], 'bet.refunded': [['betting']], 'bet.rejected': [['betting']],
  'wallet.updated': [['betting']], 'reward.credited': [['betting'], ['predictions']],
  'prediction.settled': [['predictions'], ['betting']], 'match.wrapup': [['predictions']], 'invite.joined': [['invites'], ['predictions']], 'badge.unlocked': [['predictions']], 'shield.upgraded': [['predictions']],
  'challenge.received': [['predictions']], 'challenge.accepted': [['predictions']], 'challenge.expired': [['predictions']],
  'leaderboard.updated': [['predictions']], 'match_game.updated': [['match-games']], 'match_game.invited': [['match-games']], 'eligibility.changed': [['betting'], ['access'], ['kyc']], 'identity_check': [['kyc'], ['access']], 'approval.updated': [['approvals']],
};

/** A reward line with its sign: a wrong pick now costs points (a negative value, status "deducted"). */
const points = (r?: { value?: number }) => (r?.value ? ` ${r.value > 0 ? '+' : '−'}${Math.abs(r.value)} pts` : '');

/** What to say about an event, and where tapping it goes; null for the ones that only refresh. */
export function sayEvent(type: string, p: Record<string, any> = {}): { text: string; to?: string; tone: 'good' | 'bad' | 'info' } | null {
  switch (type) {
    case 'prediction.settled':
      return p.result === 'correct' ? { text: `Correct!${points(p.reward)}`, to: '/betting/bets', tone: 'good' }
        : p.result === 'void' ? { text: 'A pick was voided', to: '/betting/bets', tone: 'info' } : { text: `Not this time${points(p.reward)}`, to: '/betting/bets', tone: 'bad' };
    case 'match.wrapup': return { text: `Match wrap-up: ${Number(p.pointsNet) > 0 ? '+' : ''}${p.pointsNet ?? 0} pts${p.rank ? `, #${p.rank} of ${p.players}` : ''}`, to: p.matchId ? `/match/${encodeURIComponent(p.matchId)}` : '/betting/bets', tone: Number(p.pointsNet) >= 0 ? 'good' : 'info' };
    case 'invite.joined': return { text: `${p.name ?? 'A friend'} joined${p.points ? `: +${p.points} pts` : ''}`, to: '/invite', tone: 'good' };
    case 'bet.settled': return { text: p.result === 'won' || p.status === 'won' ? 'You won a bet' : 'A bet was settled', to: '/betting/bets', tone: p.result === 'won' || p.status === 'won' ? 'good' : 'info' };
    case 'bet.refunded': return { text: 'A bet was refunded', to: '/betting/bets', tone: 'info' };
    case 'bet.rejected': return { text: p.message ?? 'A bet was not accepted', to: '/betting/bets', tone: 'bad' };
    case 'reward.credited': return { text: `Reward credited${points(p.reward ?? p)}`, to: '/betting/wallet', tone: 'good' };
    case 'badge.unlocked': return { text: `Badge unlocked${p.name ? `: ${p.name}` : ''}`, to: '/predict/achievements', tone: 'good' };
    case 'shield.upgraded': return { text: 'Your shield was upgraded', to: '/predict/achievements', tone: 'good' };
    case 'challenge.received': return { text: `${p.createdByName ?? 'A friend'} challenged you`, to: '/predict/challenges', tone: 'info' };
    case 'challenge.accepted': return { text: 'A friend took your challenge', to: '/predict/challenges', tone: 'info' };
    case 'match_game.invited': return { text: `${p.by ?? 'A friend'} invited you to ${p.title ?? 'a game'}`, to: p.matchId ? `/match/${encodeURIComponent(p.matchId)}` : undefined, tone: 'info' };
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
  // A server nudge ({title, body, button, action}) shows as the same dismissible card.
  if (type === 'nudge') showMoment({ title: env.payload?.title, body: env.payload?.body, action: { label: env.payload?.button ?? env.payload?.action?.label, route: env.payload?.action?.route } }, env.eventId ?? `${Date.now()}`);
  if (type === 'match.moment') showMoment(env.payload ?? {}, env.eventId ?? `${Date.now()}`);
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
    let lastSeq = 0;
    let poll: ReturnType<typeof setInterval> | undefined;
    const apply = (e: SseEvent) => { const env = handleUserEvent(client, e, seen); if (env?.sequence && env.sequence > lastSeq) lastSeq = env.sequence; };
    const stop = openStream(exp.contractEndpoints?.userStream ?? '/betting/me/stream', { onEvent: apply });
    // A safety net under the stream: anything it has not delivered yet is fetched from the catch-up list and shown the same way (events already seen are skipped).
    // The first pass only learns where the history ends (no toasts): what happened before this page opened is not news, so a refresh does not replay it.
    let primed = false;
    const catchUp = async () => {
      const quiet = !primed;
      try {
        // {events:[envelope…]}, oldest first, up to 100 a call: ask again from the last sequence while a full page comes back.
        for (let page = 0; page < (quiet ? 30 : 5); page++) {
          const r = await api<{ events?: Envelope[] } | Envelope[]>(`/betting/me/events?after=${lastSeq}`);
          const list = (Array.isArray(r) ? r : r?.events ?? []) as Envelope[];
          const before = lastSeq;
          for (const env of list) {
            if (quiet) { if (env?.eventId) seen.add(env.eventId); if (env?.sequence && env.sequence > lastSeq) lastSeq = env.sequence; }
            else if (env?.eventType) apply({ event: env.eventType, data: JSON.stringify(env) });
          }
          if (list.length < 100 || lastSeq === before) break;
        }
        primed = true;
      } catch { /* the stream is the main line; this is only a net under it */ }
    };
    void catchUp();
    poll = setInterval(catchUp, 20_000);
    return () => { clearInterval(poll); stop(); };
  }, [live, client, exp.contractEndpoints?.userStream]);
  return null;
}
