/** Edit your own profile. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { Button, Field, go, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { enc, useAct } from '@/social/api';
import type { Profile } from './[id]';

function Form({ me }: { me: Profile }) {
  const [displayName, setDisplayName] = useState(me.displayName ?? '');
  const [handle, setHandle] = useState(me.handle ?? '');
  const [bio, setBio] = useState(me.bio ?? '');
  const [saved, setSaved] = useState(false);
  const save = useAct('me', 'profile');

  return (
    <>
      <Field label="Name" value={displayName} onChangeText={setDisplayName} maxLength={64} />
      <Field label="Handle" value={handle} onChangeText={t => setHandle(t.replace(/[^\w.]/g, '').toLowerCase())} autoCapitalize="none" maxLength={30} />
      <Field label="About you" value={bio} onChangeText={setBio} multiline maxLength={300} />
      <Problem error={save.error} />
      {saved ? <Muted>Saved.</Muted> : null}
      <Button label="SAVE" busy={save.isPending} disabled={!displayName.trim()}
        onPress={() => save.mutate(async () => {
          setSaved(false);
          await api('/me', { body: { displayName: displayName.trim(), handle: handle || undefined, bio: bio.trim() } });
          await refreshAccount().catch(() => undefined);
          setSaved(true);
        })} />
      <Button secondary label="VIEW MY PROFILE" onPress={() => go(`/people/${enc(me.userId)}`)} />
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
    <Screen title="My profile">
      <SignedIn why="Sign in to set up your profile."><Mine /></SignedIn>
    </Screen>
  );
}
