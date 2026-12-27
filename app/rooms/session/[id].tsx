/** A live session: join its call; star sessions also take questions. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Share } from 'react-native';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, Field, go, Heading, leave, Loading, Muted, Problem, requireSignIn, Screen, Windowed, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct, when } from '@/social/api';
import { LiveCall, type Call } from '@/social/LiveCall';
import { KIND_NAMES, type LiveSession } from '..';
import { tr } from '@/i18n/tr';

interface Question { id: string; text: string; votes: number; votedByMe: boolean; status: string; answer?: string | null }

function Questions({ path, host }: { path: string; host: boolean }) {
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState<Record<string, string>>({});
  const questions = useQuery({ queryKey: ['questions', path], queryFn: () => api<{ items: Question[] }>(`${path}/questions`), refetchInterval: 5000 });
  const act = useAct('questions');
  const reply = (id: string, body: object) => act.mutate(() => api(`${path}/questions/${enc(id)}/answer`, { body }));

  return (
    <>
      <Heading>{tr('Questions')}</Heading>
      <Field value={text} onChangeText={setText} placeholder={tr('Ask a question')} maxLength={280} multiline />
      <Button secondary label={tr('ASK')} busy={act.isPending} disabled={!text.trim()}
        onPress={() => act.mutate(() => api(`${path}/questions`, { body: { text: text.trim() } }).then(() => setText('')))} />
      <Problem error={questions.error ?? act.error} />
      {questions.data ? <Windowed items={questions.data.items.filter(q => q.status !== 'dismissed')} noun="questions" render={q => (
        <Card key={q.id} title={q.text} detail={q.answer ? `Answer: ${q.answer}` : q.status === 'answered' ? 'Answered live' : null}>
          <Wrap>
            <Chip label={`▲ ${q.votes}`} on={q.votedByMe} onPress={() => act.mutate(() => api(`${path}/questions/${enc(q.id)}/vote`, { method: 'POST' }))} />
          </Wrap>
          {host && q.status === 'open' ? (
            <>
              <Field value={answer[q.id] ?? ''} onChangeText={t => setAnswer(a => ({ ...a, [q.id]: t }))} placeholder={tr('Written answer (optional)')} maxLength={1000} />
              <Wrap>
                <Chip label={tr('Answered')} onPress={() => reply(q.id, { answer: answer[q.id]?.trim() || null })} />
                <Chip label={tr('Dismiss')} onPress={() => reply(q.id, { dismiss: true })} />
              </Wrap>
            </>
          ) : null}
        </Card>
      )} /> : null}
    </>
  );
}

export default function SessionScreen() {
  const { id, invite } = useLocalSearchParams<{ id: string; invite?: string }>();
  const { signedIn, user } = useSession();
  const [joined, setJoined] = useState<{ session: LiveSession; call: Call }>();
  const [inCall, setInCall] = useState(false);
  const path = `/cowatch/${enc(id)}`;
  // A private session is hidden until you have joined it.
  const found = useQuery({ queryKey: ['cowatch', id, signedIn], queryFn: () => api<LiveSession>(path), retry: false, refetchInterval: 10_000 });
  const act = useAct('cowatch');
  const s = found.data ?? joined?.session;
  const host = !!s && s.hostId === user?.userId;
  const code = found.data?.inviteCode ?? invite;

  const join = () => requireSignIn(signedIn) && act.mutate(async () => {
    const r = await api<{ session: LiveSession; livekitToken: string; url: string; perks?: Call['perks']; upgrade?: Call['upgrade'] }>(`${path}/join${invite ? `?inviteCode=${enc(invite)}` : ''}`, { method: 'POST' });
    setJoined({ session: r.session, call: { url: r.url, token: r.livekitToken, perks: r.perks, upgrade: r.upgrade } });
    setInCall(true);
  });

  return (
    <Screen title={s?.title ?? 'Live session'}>
      {found.isLoading ? <Loading /> : null}
      {!s && !invite ? <Problem error={found.error} /> : null}
      {s ? (
        <Muted>
          {[KIND_NAMES[s.kind] ?? s.kind, s.scheduledAt ? when(s.scheduledAt) : s.status, `${s.participantCount}/${s.maxParticipants}`].join(' · ')}
        </Muted>
      ) : null}
      {s?.brand?.name ? <Body>{s.brand.name}</Body> : null}
      <Problem error={act.error} />
      {s?.status === 'ended' ? <Muted>{tr('This session has ended.')}</Muted> : (
        <>
          <Button label={joined ? 'BACK TO THE CALL' : 'JOIN'} busy={act.isPending} onPress={() => (joined ? setInCall(true) : join())} />
          {s?.tierRequired === 'paid' && !joined ? <Button secondary label={tr('SEE PLANS')} onPress={() => go('/account/plans')} /> : null}
          {s?.eventId && !joined ? <Button secondary label={tr('SEE PASSES')} onPress={() => go('/passes')} /> : null}
        </>
      )}
      {s && (!s.private || code) ? (
        <Button secondary label={tr('INVITE')} onPress={() => Share.share({
          message: s.private ? `Join my Immerzap ${s.title}. Paste this in Live rooms: ${id}:${code}` : `Join me on Immerzap: ${s.title}. Find it in Live rooms.`,
        })} />
      ) : null}
      {joined ? (
        <Button secondary label={tr('LEAVE')} busy={act.isPending} onPress={() => act.mutate(() => api(`${path}/leave`, { method: 'POST' }).then(leave))} />
      ) : null}
      {host && s?.status !== 'ended' ? (
        <>
          <Button secondary label={tr('END FOR EVERYONE')} busy={act.isPending} onPress={() => act.mutate(() => api(`${path}/end`, { method: 'POST' }))} />
          {s?.private ? <Button secondary label={tr('NEW INVITE CODE')} busy={act.isPending} onPress={() => act.mutate(() => api(`${path}/invite/rotate`, { method: 'POST' }))} /> : null}
        </>
      ) : null}
      {joined && s?.kind === 'star_session' ? <Questions path={path} host={host} /> : null}
      <LiveCall
        call={inCall ? joined?.call ?? null : null} onClose={() => setInCall(false)}
        micOn={host || (s?.kind !== 'concert' && s?.kind !== 'star_session')}
      />
    </Screen>
  );
}
