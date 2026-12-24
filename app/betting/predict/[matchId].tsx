/** Predict: choose an event in the match, pick an answer, share it with friends, lock it. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, go, Heading, Loading, Muted, Problem, requireSignIn, Screen, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { useExperience, usePredictSummary, type Pick } from '@/play/betMode';
import { PeoplePicker, personName, type Person } from '@/social/PeoplePicker';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';

interface Options {
  matchId: string; status: string; home: string; away: string; score: { home: number; away: number }; clock?: string;
  events: { eventId: string; name: string; suspended: boolean; rewardPoints: number; lock: string; picks: { selectionId: string; label: string }[] }[];
}
interface Friend { userId: string; name: string; avatarUrl?: string; label: string; market: string; status: string; sameAsMine: boolean }

function Friends({ matchId }: { matchId: string }) {
  const friends = useQuery({ queryKey: ['predictions', 'friends', matchId], queryFn: () => api<{ items: Friend[] }>(`/predictions/matches/${enc(matchId)}/friends`), refetchInterval: 20_000 });
  return (
    <>
      <Heading>Friend activity</Heading>
      <Problem error={friends.error} />
      {friends.data && !friends.data.items.length ? <Muted>No friend activity yet. Picks from friends appear here once they lock in.</Muted> : null}
      {friends.data?.items.map(f => (
        <Card key={`${f.userId}-${f.market}`} title={f.name} detail={`Picked ${f.label}${f.market ? ` · ${f.market}` : ''}`}>
          <Muted>{f.sameAsMine ? 'Same pick' : 'Other side'}</Muted>
        </Card>
      ))}
    </>
  );
}

export default function PredictScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const exp = useExperience();
  const { signedIn } = useSession();
  const client = useQueryClient();
  const [eventId, setEventId] = useState<string>();
  const [selectionId, setSelectionId] = useState<string>();
  const [shared, setShared] = useState<Person[]>([]);
  const [shield, setShield] = useState(false);
  const options = useQuery({ queryKey: ['predictions', 'options', matchId], queryFn: () => api<Options>(`/predictions/matches/${enc(matchId)}/options`), refetchInterval: 15_000 });
  const summary = usePredictSummary(signedIn);
  const lock = useMutation({
    mutationFn: () => api<Pick>('/predictions', { body: { selectionId, shareWith: shared.map(p => p.userId), shareCircles: [], useShield: shield } }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['predictions'] }); },
  });
  useLeaveIfDisabled(options.error, lock.error);

  const o = options.data;
  const event = o?.events.find(e => e.eventId === eventId);
  const done = lock.data;
  return (
    <Screen title={o ? `${o.home} v ${o.away}` : exp.labels.title}>
      {options.isLoading ? <Loading /> : null}
      <Problem error={options.error} />
      {o ? <Muted>{o.status === 'live' ? `${o.score.home}-${o.score.away} · ${o.clock ?? 'Live'}` : o.status === 'finished' ? 'Finished' : 'Not started'}</Muted> : null}
      {done ? (
        <>
          <Heading>{exp.labels.receiptTitle}: {done.label}</Heading>
          <Muted>{done.market} · {exp.labels.pending} · +{done.rewardPoints} pts if correct{done.changed ? ' · Pick changed' : ''}{done.early ? ' · Early caller' : ''}</Muted>
          <Friends matchId={matchId} />
          <Button label="VIEW MY PICKS" onPress={() => go('/betting/bets')} />
          <Button secondary label="PICK ANOTHER" onPress={() => { lock.reset(); setSelectionId(undefined); setEventId(undefined); }} />
        </>
      ) : (
        <>
          <Heading>1. Match event</Heading>
          {o && !o.events.length ? <Muted>No events open for this match.</Muted> : null}
          {o?.events.map(e => (
            <Card key={e.eventId} title={e.name} detail={`${e.suspended ? 'Closed' : `Locks ${e.lock}`} · +${e.rewardPoints} pts`}
              onPress={e.suspended ? undefined : () => { setEventId(e.eventId); setSelectionId(undefined); }}>
              {e.eventId === eventId ? <Body>Selected</Body> : null}
            </Card>
          ))}
          {event ? (
            <>
              <Heading>2. Your pick</Heading>
              <Muted>Locks {event.lock}.</Muted>
              <Wrap>{event.picks.map(p => <Chip key={p.selectionId} label={p.label} on={p.selectionId === selectionId} onPress={() => setSelectionId(p.selectionId)} />)}</Wrap>
            </>
          ) : null}
          {selectionId ? (
            <>
              <Heading>3. Share (optional)</Heading>
              <PeoplePicker label="Friends who can see this pick" picked={shared.map(p => p.userId)} onPick={p => setShared(s => s.some(x => x.userId === p.userId) ? s.filter(x => x.userId !== p.userId) : [...s, p])} />
              {shared.length ? <Muted>Sharing with {shared.map(personName).join(', ')}</Muted> : null}
              {summary.data?.shields ? <Chip label={`Use a shield (${summary.data.shields} left)`} on={shield} onPress={() => setShield(v => !v)} /> : null}
              <Problem error={lock.error} />
              <Button label={exp.labels.place.toUpperCase()} busy={lock.isPending} onPress={() => requireSignIn(signedIn) && lock.mutate()} />
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}
