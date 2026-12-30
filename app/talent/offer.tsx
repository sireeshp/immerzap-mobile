/** Offer your own time: apply, then publish free slots once approved. */
import { DateField } from '@/components/DateField';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Chip, Field, Heading, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct, when } from '@/social/api';
import { KINDS, type Talent } from '.';
import { tr } from '@/i18n/tr';

const list = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean);

function Slots({ talent }: { talent: Talent }) {
  const [start, setStart] = useState('');
  const [minutes, setMinutes] = useState('60');
  const act = useAct('talent');
  const at = new Date(start.trim().replace(' ', 'T'));
  const valid = !Number.isNaN(at.getTime()) && Number(minutes) >= 5;

  return (
    <>
      <Heading>{tr('Your free times')}</Heading>
      {talent.availability?.flatMap(s => s.windows).map(w => <Muted key={w.start}>{when(w.start)} {tr('to')} {when(w.end)}</Muted>)}
      <DateField label={tr('Start (your time)')} value={start} onChange={setStart} time min={new Date()} />
      <Field label={tr('Length in minutes')} value={minutes} onChangeText={t => setMinutes(t.replace(/\D/g, ''))} keyboardType="number-pad" />
      <Problem error={act.error} />
      <Button label={tr('ADD TIME')} busy={act.isPending} disabled={!valid}
        onPress={() => act.mutate(async () => {
          await api('/talent/me/slots', { body: { start: at.toISOString(), end: new Date(at.getTime() + Number(minutes) * 60_000).toISOString() } });
          setStart('');
        })} />
    </>
  );
}

function Apply({ approved }: { approved?: Talent }) {
  const { user } = useSession();
  const [name, setName] = useState(approved?.displayName ?? user?.displayName ?? '');
  const [kind, setKind] = useState(approved?.kind ?? 'commentator');
  const [bio, setBio] = useState(approved?.bio ?? '');
  const [sports, setSports] = useState(approved?.sports?.join(', ') ?? '');
  const [languages, setLanguages] = useState(approved?.languages.join(', ') ?? 'en');
  const [rate, setRate] = useState(approved ? String(approved.ratePerMinute / 100) : '');
  const [status, setStatus] = useState('');
  const act = useAct('talent');
  const ratePerMinute = Math.round(Number(rate) * 100);

  return (
    <>
      <Heading>{approved ? 'Your details' : 'Apply'}</Heading>
      <Field label={tr('Public name')} value={name} onChangeText={setName} maxLength={64} />
      <Wrap>{KINDS.map(k => <Chip key={k} label={k} on={kind === k} onPress={() => setKind(k)} />)}</Wrap>
      <Field label={tr('About you')} value={bio} onChangeText={setBio} multiline maxLength={500} />
      <Field label={tr('Sports (comma separated)')} value={sports} onChangeText={setSports} />
      <Field label={tr('Language codes (comma separated)')} value={languages} onChangeText={setLanguages} autoCapitalize="none" />
      <Field label={tr('Price per minute (USD)')} value={rate} onChangeText={setRate} keyboardType="decimal-pad" />
      <Problem error={act.error} />
      {status ? <Muted>{status === 'approved' ? 'Saved.' : `Sent. Your application is ${status}.`}</Muted> : null}
      <Button secondary={!!approved} label={approved ? 'SAVE' : 'SEND APPLICATION'} busy={act.isPending}
        disabled={!name.trim() || !list(languages).length || !(ratePerMinute > 0)}
        onPress={() => act.mutate(async () => {
          const saved = await api<Talent>('/talent/register', {
            body: { displayName: name.trim(), kind, bio: bio.trim() || null, sports: list(sports), languages: list(languages), ratePerMinute },
          });
          setStatus(saved.status);
        })} />
    </>
  );
}

function Offer() {
  const { user } = useSession();
  // Only approved talent is returned, so "not found" means not applied or still waiting.
  const me = useQuery({ queryKey: ['talent', 'one', user?.userId], queryFn: () => api<Talent>(`/talent/${enc(user!.userId)}`), retry: false });
  useLeaveIfDisabled(me.error);
  if (me.isLoading) return <Loading />;
  return (
    <>
      {me.data ? <Slots talent={me.data} /> : <Muted>{tr('Applications are checked before your profile appears.')}</Muted>}
      <Apply approved={me.data} />
    </>
  );
}

export default function OfferScreen() {
  return (
    <Screen title={tr('Offer your time')}>
      <SignedIn why={tr('Sign in to offer your time.')}><Offer /></SignedIn>
    </Screen>
  );
}
