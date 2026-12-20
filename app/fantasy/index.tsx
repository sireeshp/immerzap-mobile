/** Fantasy: matches open for picking, and private leagues. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Share } from 'react-native';
import { api } from '@/api/http';
import { useScreenText } from '@/api/screenText';
import { Body, Button, Card, Empty, Field, go, Heading, Loading, Muted, Problem, requireSignIn, Screen, useLeaveIfDisabled } from '@/components/ui';
import { PlayerName } from '@/components/PlayerName';
import { useSession } from '@/state/session';

export interface MatchRow { matchId: string; sport: string; league: string; home: string; away: string; status: string; locksInSeconds: number; simulated: boolean }
interface League { id: string; name: string; code: string }
interface Standing { userId: string; name: string; points: number; matches: number }

export const matchStatus = (m: MatchRow) =>
  m.status === 'open' ? `Locks in ${Math.ceil(m.locksInSeconds / 60)} min` : m.status === 'live' ? 'Live' : 'Finished';

function Leagues() {
  const client = useQueryClient();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [open, setOpen] = useState('');
  const leagues = useQuery({ queryKey: ['leagues'], queryFn: () => api<{ items: League[] }>('/fantasy/leagues') });
  const table = useQuery({ queryKey: ['league', open], queryFn: () => api<{ standings: Standing[] }>(`/fantasy/leagues/${open}`), enabled: !!open });
  const add = useMutation({
    mutationFn: (req: { path: string; body: object }) => api(req.path, { body: req.body }),
    onSuccess: () => { setName(''); setCode(''); client.invalidateQueries({ queryKey: ['leagues'] }); },
  });

  return (
    <>
      <Problem error={leagues.error ?? table.error ?? add.error} />
      {leagues.data?.items.map(l => (
        <Card key={l.id} title={l.name} detail={`Join code ${l.code}`} onPress={() => setOpen(open === l.id ? '' : l.id)}>
          {open === l.id ? (
            <>
              {table.data?.standings.map((s, i) => <PlayerName key={s.userId} userId={s.userId} name={s.name} before={`${i + 1}. `} after={`  ${s.points} pts (${s.matches} played)`} />)}
              <Button secondary label="SHARE CODE" onPress={() => Share.share({ message: `Join my Immerzap fantasy league with code ${l.code}` })} />
            </>
          ) : null}
        </Card>
      ))}
      <Field label="New league" value={name} onChangeText={setName} maxLength={80} placeholder="League name" />
      <Button secondary label="CREATE LEAGUE" disabled={!name.trim()} busy={add.isPending} onPress={() => add.mutate({ path: '/fantasy/leagues', body: { name: name.trim() } })} />
      <Field label="Join with a code" value={code} onChangeText={setCode} maxLength={16} autoCapitalize="characters" />
      <Button secondary label="JOIN LEAGUE" disabled={!code.trim()} busy={add.isPending} onPress={() => add.mutate({ path: '/fantasy/leagues/join', body: { code: code.trim() } })} />
    </>
  );
}

export default function FantasyScreen() {
  const server = useScreenText();
  const { signedIn } = useSession();
  const matches = useQuery({ queryKey: ['fantasy'], queryFn: () => api<{ items: MatchRow[] }>('/fantasy/matches'), refetchInterval: 30_000 });
  useLeaveIfDisabled(matches.error);

  return (
    <Screen title="Fantasy" chips={matches.data?.items.some(m => m.simulated)}>
      {server?.description ? null : <Muted>Free to play. Pick eleven players before the match starts.</Muted>}
      {matches.data && !matches.data.items.length ? <Empty>No matches open right now.</Empty> : null}
      {matches.isLoading ? <Loading /> : null}
      <Problem error={matches.error} />
      {matches.data?.items.map(m => (
        <Card key={m.matchId} title={`${m.home} v ${m.away}`} detail={`${m.league} · ${matchStatus(m)}`} onPress={() => go(`/fantasy/${encodeURIComponent(m.matchId)}`)} />
      ))}
      <Heading>My leagues</Heading>
      {signedIn ? <Leagues /> : <Button secondary label="SIGN IN TO PLAY IN LEAGUES" onPress={() => requireSignIn(false)} />}
    </Screen>
  );
}
