/** Pick a team for one match, then follow its points. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, Heading, Loading, Muted, Problem, requireSignIn, Screen, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { PlayerName } from '@/components/PlayerName';
import { useSession } from '@/state/session';
import { matchStatus, type MatchRow } from './index';

interface Player { id: string; name: string; role: string; team: string; credits: number; points: number }
interface Match extends MatchRow { players: Player[] }
interface Rules { squadSize: number; budget: number; maxFromOneTeam: number; roles: Record<string, Record<string, [number, number]>> }
interface Team { players: string[]; captain: string; vice: string; points?: number }
interface Entry { userId: string; name: string; rank: number; points: number }

export default function FantasyMatchScreen() {
  const matchId = encodeURIComponent(useLocalSearchParams<{ matchId: string }>().matchId);
  const { signedIn } = useSession();
  const client = useQueryClient();
  const match = useQuery({
    queryKey: ['fantasy', matchId],
    queryFn: () => api<Match>(`/fantasy/matches/${matchId}`),
    refetchInterval: q => (q.state.data?.status === 'live' ? 5_000 : 30_000),
  });
  const rules = useQuery({ queryKey: ['fantasy-rules'], queryFn: () => api<Rules>('/fantasy/rules') });
  const mine = useQuery({ queryKey: ['fantasy-team', matchId], queryFn: () => api<{ team: Team | null }>(`/fantasy/matches/${matchId}/team`), enabled: signedIn, refetchInterval: 10_000 });
  const board = useQuery({ queryKey: ['fantasy-board', matchId], queryFn: () => api<{ entries: Entry[] }>(`/fantasy/matches/${matchId}/leaderboard`), enabled: signedIn, refetchInterval: 10_000 });
  const [picked, setPicked] = useState<string[]>([]);
  const [captain, setCaptain] = useState('');
  const [vice, setVice] = useState('');
  useLeaveIfDisabled(match.error);

  const saved = mine.data?.team;
  const savedKey = saved ? `${saved.players.join()}|${saved.captain}|${saved.vice}` : '';
  useEffect(() => {
    if (!saved) return;
    setPicked(saved.players);
    setCaptain(saved.captain);
    setVice(saved.vice);
  }, [savedKey]);

  const save = useMutation({
    mutationFn: () => api(`/fantasy/matches/${matchId}/team`, { method: 'PUT', body: { players: picked, captain, viceCaptain: vice } }),
    onSuccess: () => Promise.all([mine.refetch(), client.invalidateQueries({ queryKey: ['fantasy-board', matchId] })]),
  });

  const m = match.data;
  const open = m?.status === 'open';
  const size = rules.data?.squadSize ?? 11;
  const spent = (m?.players ?? []).filter(p => picked.includes(p.id)).reduce((sum, p) => sum + p.credits, 0);
  const roles = (m && rules.data?.roles[m.sport]) || {};
  const toggle = (id: string) => {
    if (picked.includes(id)) {
      setPicked(picked.filter(p => p !== id));
      if (captain === id) setCaptain('');
      if (vice === id) setVice('');
    } else if (picked.length < size) setPicked([...picked, id]);
  };

  return (
    <Screen title={m ? `${m.home} v ${m.away}` : 'Match'} chips={m?.simulated}>
      {match.isLoading ? <Loading /> : null}
      <Problem error={match.error ?? rules.error ?? mine.error} />
      {m ? <Muted>{m.league} · {matchStatus(m)}</Muted> : null}
      {saved?.points != null && !open ? <Body>Your team: {saved.points} points</Body> : null}

      {open ? (
        <Muted>
          {picked.length}/{size} picked · {spent}/{rules.data?.budget ?? 100} credits · at most {rules.data?.maxFromOneTeam ?? 7} from one team.{'\n'}
          {Object.entries(roles).map(([role, [low, high]]) => `${role} ${(m?.players ?? []).filter(p => p.role === role && picked.includes(p.id)).length} (${low}-${high})`).join('  ')}
        </Muted>
      ) : null}

      {m?.players.filter(p => open || picked.includes(p.id)).map(p => (
        <Card
          key={p.id}
          icon={picked.includes(p.id) ? 'check-circle' : 'radio-button-unchecked'}
          title={`${p.name}${captain === p.id ? ' (C)' : vice === p.id ? ' (VC)' : ''}`}
          detail={`${p.role} · ${p.team} · ${open ? `${p.credits} credits` : `${p.points} points`}`}
          onPress={open ? () => toggle(p.id) : undefined}
        >
          {open && picked.includes(p.id) ? (
            <Wrap>
              <Chip label="Captain 2x" on={captain === p.id} onPress={() => { setCaptain(p.id); if (vice === p.id) setVice(''); }} />
              <Chip label="Vice 1.5x" on={vice === p.id} onPress={() => { setVice(p.id); if (captain === p.id) setCaptain(''); }} />
            </Wrap>
          ) : null}
        </Card>
      ))}

      {open ? (
        <>
          <Problem error={save.error} />
          {save.isSuccess ? <Muted>Team saved.</Muted> : null}
          <Button
            label="SAVE TEAM" busy={save.isPending}
            disabled={signedIn && (picked.length !== size || !captain || !vice)}
            onPress={() => requireSignIn(signedIn) && save.mutate()}
          />
        </>
      ) : null}

      {board.data?.entries.length ? <Heading>Leaderboard</Heading> : null}
      {board.data?.entries.slice(0, 20).map(e => (
        <PlayerName key={e.userId} userId={e.userId} name={e.name} before={`${e.rank}. `} after={`  ${e.points} pts`} />
      ))}
    </Screen>
  );
}
