/** Fantasy: matches to pick a team for, your entries, and a private contest by code. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { useScreenText } from '@/api/screenText';
import { Button, Card, Empty, Field, go, Heading, Loading, Muted, Problem, requireSignIn, Screen, useLeaveIfDisabled, Windowed } from '@/components/ui';
import { fixture, whenWords, type Contest, type FantasyMatch, type MyEntry } from '@/fantasy/api';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

export const matchStatus = whenWords;

function Mine() {
  const entries = useQuery({ queryKey: ['fantasy', 'entries'], queryFn: () => api<{ items: MyEntry[] }>('/fantasy/me/entries') });
  const items = entries.data?.items ?? [];
  return (
    <>
      <Problem error={entries.error} />
      {entries.data && !items.length ? <Muted>{tr('No entries yet. Pick a match above, build a team and join a contest.')}</Muted> : null}
      <Windowed items={items} noun="entries" render={e => (
        <Card key={e.entryId} title={e.contest} detail={[e.teamName, e.rank ? `Rank ${e.rank}` : null, e.points != null ? `${e.points} pts` : null, e.prize ? `Won ${e.prize}` : null, e.status].filter(Boolean).join(' · ')} onPress={() => go(`/fantasy/${encodeURIComponent(e.matchId)}`)} />
      )} />
    </>
  );
}

function ByCode() {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function find() {
    setBusy(true); setError(null);
    try {
      const c = await api<Contest>(`/fantasy/code/${encodeURIComponent(code.trim())}`);
      go(`/fantasy/${encodeURIComponent(c.matchId)}?contest=${encodeURIComponent(c.contestId)}`);
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  return (
    <>
      <Field label={tr('Join a private contest with a code')} value={code} onChangeText={setCode} maxLength={16} autoCapitalize="characters" />
      <Button secondary label={tr('FIND CONTEST')} disabled={!code.trim()} busy={busy} onPress={find} />
      <Problem error={error} />
    </>
  );
}

export default function FantasyScreen() {
  const server = useScreenText();
  const { signedIn } = useSession();
  const matches = useQuery({ queryKey: ['fantasy'], queryFn: () => api<{ items: FantasyMatch[]; groups?: { sport: string; label: string; count: number; items: FantasyMatch[] }[] }>('/fantasy/matches'), refetchInterval: 30_000 });
  useLeaveIfDisabled(matches.error);
  // The classics card is drawn only when the server has classics to offer.
  const classics = useQuery({ queryKey: ['fantasy', 'classics'], retry: false, queryFn: () => api<{ enabled?: boolean; items: unknown[] }>('/fantasy/classics') });
  const hasClassics = classics.data?.enabled !== false && !!classics.data?.items?.length;
  // One section per sport when the server groups them; a plain list otherwise.
  type Row = { head: string } | FantasyMatch;
  // A team cannot be made once a match has started, so only matches still open are listed.
  const open = (m: FantasyMatch) => !m.locked && !m.finished && m.status !== 'live' && m.status !== 'finished';
  const rows: Row[] = matches.data?.groups?.length
    ? matches.data.groups.flatMap(g => { const items = g.items.filter(open); return items.length ? [{ head: g.sport === 'esports' && !g.label ? 'Esports' : g.label }, ...items] : []; })
    : (matches.data?.items ?? []).filter(open);

  return (
    <Screen title={tr('Fantasy')} list={{
      data: rows, key: m => ('head' in m ? `h:${m.head}` : m.matchId),
      render: m => 'head' in m ? <Heading>{m.head}</Heading> : <Card title={fixture(m)} detail={[m.league, whenWords(m), m.contests ? `${m.contests} contests` : null].filter(Boolean).join(' · ')} onPress={() => go(`/fantasy/${encodeURIComponent(m.matchId)}`)} />,
      footer: (
        <>
          {hasClassics ? <Card icon="emoji-events" title={tr('Beat the Legend')} detail={tr('Play a real past match and see how close you get to the best possible team.')} onPress={() => go('/fantasy/classics')} /> : null}
          <Heading>{tr('My entries')}</Heading>
          {signedIn ? <><Mine /><ByCode /></> : <Button secondary label={tr('SIGN IN TO PLAY CONTESTS')} onPress={() => requireSignIn(false)} />}
        </>
      ),
    }}>
      {server?.description ? null : <Muted>{tr('Free to play. Pick eleven players before the match starts.')}</Muted>}
      {matches.data && !rows.length ? <Empty>{tr('No matches open right now.')}</Empty> : null}
      {matches.isLoading ? <Loading /> : null}
      <Problem error={matches.error} />
    </Screen>
  );
}
