/** Edit your own profile. */
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { Button, Field, go, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { enc, useAct } from '@/social/api';
import type { Profile } from './[id]';
import { tr } from '@/i18n/tr';

function Form({ me }: { me: Profile }) {
  const [displayName, setDisplayName] = useState(me.displayName ?? '');
  const [handle, setHandle] = useState(me.handle ?? '');
  const [bio, setBio] = useState(me.bio ?? '');
  const [saved, setSaved] = useState(false);
  const save = useAct('me', 'profile');

  // Checked as it is typed, once the typing pauses.
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setAsked(handle), 400);
    return () => clearTimeout(timer);
  }, [handle]);
  const changed = asked === handle && asked !== (me.handle ?? '') && asked.length >= 3;
  const free = useQuery({
    queryKey: ['handle', asked],
    queryFn: () => api<{ available: boolean }>(`/auth/handle/available?handle=${enc(asked)}`),
    enabled: changed,
  });

  return (
    <>
      <Field label={tr('Name')} value={displayName} onChangeText={setDisplayName} maxLength={64} />
      <Field label={tr('Handle')} value={handle} onChangeText={t => setHandle(t.replace(/[^\w.]/g, '').toLowerCase())} autoCapitalize="none" maxLength={30} />
      {changed && free.data ? <Muted>{free.data.available ? `@${asked} is free.` : `@${asked} is taken or not allowed. Use letters, numbers and _.`}</Muted> : null}
      <Field label={tr('About you')} value={bio} onChangeText={setBio} multiline maxLength={300} />
      <Problem error={save.error} />
      {saved ? <Muted>{tr('Saved.')}</Muted> : null}
      <Button label={tr('SAVE')} busy={save.isPending} disabled={!displayName.trim() || (changed && free.data?.available === false)}
        onPress={() => save.mutate(async () => {
          setSaved(false);
          await api('/me', { body: { displayName: displayName.trim(), handle: handle || undefined, bio: bio.trim() } });
          await refreshAccount().catch(() => undefined);
          setSaved(true);
        })} />
      <Button secondary label={tr('VIEW MY PROFILE')} onPress={() => go(`/people/${enc(me.userId)}`)} />
    </>
  );
}

function Mine() {
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<Profile>('/me') });
  if (me.data) return <Form me={me.data} />;
  return me.error ? <Problem error={me.error} /> : <Loading />;
}

export default function MyProfileScreen() {
  return (
    <Screen title={tr('My profile')}>
      <SignedIn why={tr('Sign in to set up your profile.')}><Mine /></SignedIn>
    </Screen>
  );
}
