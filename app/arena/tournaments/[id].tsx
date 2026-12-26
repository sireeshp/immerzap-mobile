/** One tournament: join, and for its creator start it and report winners. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Alert, Share } from 'react-native';
import { api } from '@/api/http';
import { PlayerName } from '@/components/PlayerName';
import { Body, Button, Card, Heading, Loading, Muted, Problem, requireSignIn, Screen } from '@/components/ui';
import { playerTag } from '@/play/Leaderboard';
import { useSession } from '@/state/session';
import type { Tournament } from './index';
import { tr } from '@/i18n/tr';

export default function TournamentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const client = useQueryClient();
  const { signedIn, user } = useSession();
  const path = `/tournaments/${encodeURIComponent(id)}`;
  const query = useQuery({ queryKey: ['tournament', id], queryFn: () => api<Tournament>(path), refetchInterval: 15_000 });
  const act = useMutation({
    mutationFn: (a: { do: 'join' | 'start' | 'report'; body?: object }) => api<Tournament>(`${path}/${a.do}`, { method: 'POST', body: a.body }),
    onSuccess: t => {
      client.setQueryData(['tournament', id], t);
      client.invalidateQueries({ queryKey: ['tournaments'] });
    },
  });
  const t = query.data;
  const host = t?.creatorId === user?.userId;
  const name = (u: string | null) => (!u ? 'To be decided' : u === user?.userId ? 'You' : playerTag(u));
  const report = (matchId: string, winnerId: string) => Alert.alert(`${name(winnerId)} won?`, 'This moves them to the next round.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Confirm', onPress: () => act.mutate({ do: 'report', body: { matchId, winnerId } }) },
  ]);

  return (
    <Screen title={t?.title ?? 'Tournament'}>
      {query.isLoading ? <Loading /> : null}
      <Problem error={query.error ?? act.error} />
      {t ? (
        <>
          <Muted>{t.status} · {t.entrants.length}/{t.maxEntrants} {tr('players')}</Muted>
          <PlayerName userId={t.creatorId} name={playerTag(t.creatorId)} before="Hosted by " />
          {t.champion ? <Body>{tr('Champion:')} {name(t.champion)}</Body> : null}
          {t.status === 'open' && !t.entrants.includes(user?.userId ?? '') ? (
            <Button label={tr('JOIN')} busy={act.isPending} onPress={() => requireSignIn(signedIn) && act.mutate({ do: 'join' })} />
          ) : null}
          {t.status === 'open' && host ? (
            <Button label={tr('START')} busy={act.isPending} disabled={t.entrants.length < 2} onPress={() => act.mutate({ do: 'start' })} />
          ) : null}
          <Button secondary label={tr('SHARE')} onPress={() => Share.share({ message: `Join my Immerzap tournament "${t.title}" under Arena > Tournaments` })} />
          {t.status === 'open' ? (
            <>
              <Heading>{tr('Players')}</Heading>
              {t.entrants.map(u => <PlayerName key={u} userId={u} name={playerTag(u)} />)}
            </>
          ) : t.bracket.map(m => (
            <Card key={m.matchId} title={`Round ${m.round}: ${name(m.a)} v ${name(m.b)}`} detail={m.winner ? `Winner: ${name(m.winner)}` : null}>
              {host && t.status === 'active' && !m.winner && m.a && m.b ? (
                <>
                  <Button secondary label={`${name(m.a).toUpperCase()} WON`} onPress={() => report(m.matchId, m.a!)} />
                  <Button secondary label={`${name(m.b).toUpperCase()} WON`} onPress={() => report(m.matchId, m.b!)} />
                </>
              ) : null}
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
