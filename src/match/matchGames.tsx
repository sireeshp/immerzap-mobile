/** Games tied to one match (GET /sports/matches/{id}/games): official quests, questions the live engine settles, and games people made.
 *  One card draws every kind: the server sends rounds with options, and `kind` only names the game. A kind the app does not know is skipped. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '@/api/http';
import { showInSheet } from './sheetOpener';
import { Button, Chip, go, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { Report } from '@/social/Report';
import { PeoplePicker, personName, type Person } from '@/social/PeoplePicker';
import { useBuilder } from '@/shows/builder';
import { ShareChannels } from '@/share/channels';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export const KINDS: Record<string, string> = { pick_one: 'Pick one', over_under: 'Over or under', next_event: 'What happens next', spot_it: 'Spot it', trivia: 'Trivia', bracket: 'Bracket' };

export interface GameRound {
  roundId: string; prompt: string; options: { id: string; label: string }[]; opensAt?: string; locksAt?: string;
  resolve?: { source?: 'match_event' | 'host' | 'crowd' }; status: string; result?: unknown; split?: Record<string, number>;
  you?: { answered: boolean; optionId?: string; correct?: boolean | null; points?: number };
}
export interface MatchGame {
  gameId: string; matchId: string; kind: string; title: string; rounds: GameRound[]; scoring?: { points?: number }; visibility?: string;
  value?: { points?: number; shields?: number }; tier?: string;
  status: string; mine?: boolean; official?: boolean; participants?: number; share?: { url?: string; deepLink?: string }; message?: string;
}
export interface GamesList { items: MatchGame[]; mine: MatchGame[]; canCreate: boolean; reason?: string }

export const useMatchGames = (matchId: string) => {
  const { signedIn } = useSession();
  return useQuery({ queryKey: ['match-games', matchId, signedIn], enabled: !!matchId, retry: false, queryFn: () => api<GamesList>(`/sports/matches/${encodeURIComponent(matchId)}/games`) });
};

const known = (g: MatchGame) => g.kind in KINDS;
const left = (iso?: string) => {
  if (!iso) return '';
  const s = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  return s <= 0 ? '' : s >= 3600 ? `${Math.round(s / 3600)} h left` : s >= 60 ? `${Math.ceil(s / 60)} min left` : `${s}s left`;
};

/** A 403 from answering a question of a level this person has not unlocked: what is missing. */
const tierLock = (e: unknown): { text: string }[] | null => {
  if (!(e instanceof ApiError) || e.status !== 403) return null;
  const d = e.detail && typeof e.detail === 'object' ? (e.detail as { tier?: string; missing?: { text: string }[] }) : null;
  return d?.tier && d.missing?.length ? d.missing : null;
};

function Round({ g, r }: { g: MatchGame; r: GameRound }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const done = () => client.invalidateQueries({ queryKey: ['match-games', g.matchId] });
  const answer = useMutation({ mutationFn: (optionId: string) => api(`/match-games/${encodeURIComponent(g.gameId)}/rounds/${encodeURIComponent(r.roundId)}/answer`, { body: { optionId } }), onSuccess: done });
  const reveal = useMutation({ mutationFn: (optionId: string) => api(`/match-games/${encodeURIComponent(g.gameId)}/rounds/${encodeURIComponent(r.roundId)}/reveal`, { body: { optionId } }), onSuccess: done });
  const open = r.status === 'open';
  const mine = r.you?.optionId;
  const total = Object.values(r.split ?? {}).reduce((a, b) => a + b, 0);
  const timer = r.locksAt === 'decided' ? tr('Open until it is decided') : left(r.locksAt);
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={styles.between}><Text style={styles.q}>{r.prompt}</Text>{open && timer ? <Text style={styles.small}>{timer}</Text> : null}</View>
      {r.options.map(o => {
        const picked = mine === o.id;
        const n = r.split?.[o.id];
        return (
          <Pressable key={o.id} accessibilityRole="button" accessibilityState={{ selected: picked, disabled: !open || !!mine }} disabled={!open || !!mine || answer.isPending}
            style={[styles.opt, picked && styles.on]} onPress={() => { if (requireSignIn(signedIn)) answer.mutate(o.id); }}>
            <Text style={styles.text}>{o.label}</Text>
            {n != null && total ? <Text style={styles.small}>{Math.round((n / total) * 100)}%</Text> : null}
          </Pressable>
        );
      })}
      {g.mine && open && r.resolve?.source === 'host' ? (
        <View style={{ gap: spacing.xs }}>
          <Muted>{tr('Which answer was right?')}</Muted>
          {r.options.map(o => <Button key={o.id} secondary label={o.label} busy={reveal.isPending} onPress={() => reveal.mutate(o.id)} />)}
        </View>
      ) : null}
      {r.status === 'locked' ? <Muted>{tr('Answers are closed. The result is coming.')}</Muted> : null}
      {r.status === 'void' ? <Muted>{tr('No result for this round, so nobody wins or loses.')}</Muted> : null}
      {r.status === 'settled' && r.you?.answered ? <Muted>{r.you.correct ? `${tr('You were right')}${r.you.points ? ` +${r.you.points} pts` : ''}` : r.you.correct === false ? tr('Not this time') : ''}</Muted> : null}
      {tierLock(answer.error) ? (
        <View style={{ gap: spacing.xs }}>
          <Muted>{tierLock(answer.error)!.map(m => m.text).join(' ')}</Muted>
          <Button secondary label={tr('SEE LEVELS')} onPress={() => { if (!showInSheet('/predict/tiers')) go('/predict/tiers'); }} />
        </View>
      ) : <Problem error={answer.error ?? reveal.error} />}
    </View>
  );
}

interface Leader { rank: number; userId: string; displayName?: string | null; points: number; correct?: number }
interface Board { items: Leader[]; me?: Leader | null }

/** Who is ahead in this game: friends first, or everyone. */
function Standings({ g }: { g: MatchGame }) {
  const [scope, setScope] = useState<'friends' | 'all'>('friends');
  const q = useQuery({ queryKey: ['match-games', g.matchId, g.gameId, 'board', scope], retry: false, queryFn: () => api<Board>(`/match-games/${encodeURIComponent(g.gameId)}/leaderboard?scope=${scope}`) });
  return (
    <View style={{ gap: spacing.xs }}>
      <Wrap><Chip label={tr('Friends')} on={scope === 'friends'} onPress={() => setScope('friends')} /><Chip label={tr('Everyone')} on={scope === 'all'} onPress={() => setScope('all')} /></Wrap>
      {(q.data?.items ?? []).map(l => (
        <View key={l.userId} style={styles.between}><Text style={styles.text}>{`${l.rank}. ${l.displayName ?? tr('Fan')}`}</Text><Text style={styles.small}>{l.points} pts</Text></View>
      ))}
      {q.data && !q.data.items.length ? <Muted>{tr('No answers yet.')}</Muted> : null}
      <Problem error={q.error} />
    </View>
  );
}

/** The creator picks friends to tell about the game. */
function Invite({ g }: { g: MatchGame }) {
  const [picked, setPicked] = useState<Person[]>([]);
  const send = useMutation({ mutationFn: () => api(`/match-games/${encodeURIComponent(g.gameId)}/invite`, { body: { userIds: picked.map(p => p.userId) } }), onSuccess: () => setPicked([]) });
  return (
    <View style={{ gap: spacing.xs }}>
      <PeoplePicker label={tr('Find friends')} picked={picked.map(p => p.userId)} onPick={p => setPicked(l => (l.some(x => x.userId === p.userId) ? l.filter(x => x.userId !== p.userId) : [...l, p]))} />
      {picked.length ? <Muted>{picked.map(personName).join(', ')}</Muted> : null}
      <Button label={send.isSuccess && !picked.length ? tr('INVITED') : tr('SEND INVITES')} disabled={!picked.length} busy={send.isPending} onPress={() => send.mutate()} />
      <Problem error={send.error} />
    </View>
  );
}

export function GameCard({ g }: { g: MatchGame }) {
  const client = useQueryClient();
  const del = useMutation({ mutationFn: () => api(`/match-games/${encodeURIComponent(g.gameId)}`, { method: 'DELETE' }), onSuccess: () => client.invalidateQueries({ queryKey: ['match-games', g.matchId] }) });
  const [more, setMore] = useState(false);
  const [panel, setPanel] = useState<'' | 'board' | 'invite' | 'share'>('');
  const builder = useBuilder();
  const rounds = g.rounds ?? [];
  // A game of many rounds (trivia, bracket) shows the first open one, and the rest on request.
  const first = Math.max(0, rounds.findIndex(r => r.status === 'open'));
  const shown = more ? rounds : rounds.slice(first, first + 1);
  const pts = g.scoring?.points;
  return (
    <View style={styles.card}>
      <View style={styles.between}>
        <Text style={styles.kind}>{tr(KINDS[g.kind] ?? g.kind)}{g.official ? ` · ${tr('Official')}` : ''}</Text>
        {g.participants ? <Text style={styles.small}>{g.participants} {tr('playing')}</Text> : null}
      </View>
      <Text style={styles.title}>{g.title}</Text>
      {g.status === 'held' ? <Muted>{g.message ?? tr('Waiting for a check before others can see it.')}</Muted> : null}
      {shown.map(r => <Round key={r.roundId} g={g} r={r} />)}
      {rounds.length > 1 ? <Pressable accessibilityRole="button" onPress={() => setMore(m => !m)}><Text style={styles.link}>{more ? tr('Show less') : `${tr('All rounds')} (${rounds.length})`}</Text></Pressable> : null}
      <View style={{ flexDirection: 'row', gap: spacing.m }}>
        <Pressable accessibilityRole="button" onPress={() => setPanel(p => (p === 'board' ? '' : 'board'))}><Text style={styles.link}>{tr('Standings')}</Text></Pressable>
        {g.mine && g.status !== 'held' ? <Pressable accessibilityRole="button" onPress={() => setPanel(p => (p === 'invite' ? '' : 'invite'))}><Text style={styles.link}>{tr('Invite friends')}</Text></Pressable> : null}
      </View>
      {panel === 'board' ? <Standings g={g} /> : null}
      {panel === 'invite' ? <Invite g={g} /> : null}
      {panel === 'share' && g.share?.url ? <ShareChannels link={{ url: g.share.url, text: `${g.title} on Immerzap: ${g.share.url}`, title: g.title }} /> : null}
      {!g.mine && !g.official ? <Report path={`/match-games/${encodeURIComponent(g.gameId)}/report`} what="game" reasons={builder.data?.reportReasons} /> : null}
      <View style={styles.between}>
        <Text style={styles.small}>{[pts ? `${g.value?.points ?? pts} ${tr('Play Points per right answer')}` : tr('Play Points'), g.value?.shields ? `🛡 ${g.value.shields}` : null].filter(Boolean).join(' · ')}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.m }}>
          {g.share?.url ? <Pressable accessibilityRole="button" onPress={() => setPanel(p => (p === 'share' ? '' : 'share'))}><Text style={styles.link}>{tr('Share')}</Text></Pressable> : null}
          {g.mine ? <Pressable accessibilityRole="button" onPress={() => del.mutate()}><Text style={styles.link}>{tr('Delete')}</Text></Pressable> : null}
        </View>
      </View>
    </View>
  );
}

/** The games for a match, the viewer's own first. Nothing is drawn when there are none. */
export function MatchGamesList({ matchId }: { matchId: string }) {
  const q = useMatchGames(matchId);
  const all = [...(q.data?.mine ?? []), ...(q.data?.items ?? [])].filter(known);
  if (!all.length) return null;
  return <View style={{ gap: spacing.s }}>{all.map(g => <GameCard key={g.gameId} g={g} />)}</View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: spacing.s },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.s },
  kind: { color: colors.predict, fontSize: sizes.xs, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1 },
  title: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  q: { flex: 1, color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  opt: { flexDirection: 'row', justifyContent: 'space-between', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceHi, padding: spacing.m },
  on: { borderColor: colors.brand, backgroundColor: `${colors.brand}22` },
  text: { color: colors.text, fontSize: sizes.m },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  link: { color: colors.brand, fontSize: sizes.s, fontWeight: '700' },
});
