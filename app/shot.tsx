/**
 * Screenshots only: signs in with the account in the link, then opens the screen in `to`.
 *   immerzap://shot?email=…&password=…&to=/account
 * It does nothing in a release build, so a store build cannot be signed in from a link.
 */
import { Redirect, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { signInWithPassword } from '@/auth/signIn';

export default function ShotScreen() {
  const { email, password, to } = useLocalSearchParams<{ email?: string; password?: string; to?: string }>();
  const [done, setDone] = useState(!__DEV__ || !email || !password);
  useEffect(() => {
    if (done) return;
    signInWithPassword(email!, password!).catch(() => undefined).finally(() => setDone(true));
  }, [done]);
  if (!done) return null;
  return <Redirect href={(__DEV__ && to ? to : '/') as Href} />;
}
