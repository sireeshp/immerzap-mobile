/** Two-step verification with an authenticator app. */
import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking } from 'react-native';
import { apiBase } from '@/api/config';
import { api, clientHeaders } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { Body, Button, Field, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { useAct } from '@/social/api';
import { tr } from '@/i18n/tr';

// Not through `api`: it signs the phone out on any 401, and a mistyped code is a 401.
async function verify(code: string) {
  const res = await fetch(`${apiBase()}/auth/2fa/verify`, {
    method: 'POST',
    headers: { ...clientHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  if (!res.ok) throw new Error(res.status === 401 ? 'That code is not right. Try the newest one.' : `Something went wrong (${res.status})`);
}

function TwoStep() {
  const account = useQuery({ queryKey: ['account'], queryFn: () => api<{ twoFactorEnabled: boolean }>('/me/account') });
  const [setup, setSetup] = useState<{ secret: string; otpauthUri: string }>();
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const act = useAct('account');

  if (!account.data) return account.error ? <Problem error={account.error} /> : <Loading />;
  if (account.data.twoFactorEnabled) {
    return (
      <>
        <Body>{tr('Two-step verification is on. Signing in with your password also asks for a code.')}</Body>
        <Problem error={act.error} />
        <Button secondary label={tr('TURN OFF')} busy={act.isPending}
          onPress={() => act.mutate(async () => {
            await api('/me/2fa', { body: { enable: false } });
            await refreshAccount().catch(() => undefined);
          })} />
      </>
    );
  }

  return (
    <>
      <Muted>{tr('Add a second step: a 6-digit code from an authenticator app.')}</Muted>
      {!setup ? (
        <Button label={tr('SET UP')} busy={act.isPending}
          onPress={() => act.mutate(async () => setSetup(await api('/me/2fa', { body: { enable: true } })))} />
      ) : (
        <>
          <Button secondary label={tr('OPEN MY AUTHENTICATOR APP')}
            onPress={() => Linking.openURL(setup.otpauthUri).catch(() => setNote('No authenticator app opened. Copy the key into one instead.'))} />
          <Muted>{tr('Or enter this key by hand:')}</Muted>
          <Body>{setup.secret}</Body>
          <Button secondary label={tr('COPY KEY')} onPress={() => Clipboard.setStringAsync(setup.secret).then(() => setNote('Copied.'))} />
          {note ? <Muted>{note}</Muted> : null}
          <Field label={tr('6-digit code from the app')} value={code} onChangeText={t => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" textContentType="oneTimeCode" />
          <Button label={tr('TURN ON')} busy={act.isPending} disabled={code.length !== 6}
            onPress={() => act.mutate(async () => {
              await verify(code);
              setSetup(undefined);
              setCode('');
              await refreshAccount().catch(() => undefined);
            })} />
        </>
      )}
      <Problem error={act.error} />
    </>
  );
}

export default function SecurityScreen() {
  return (
    <Screen title={tr('Two-step verification')}>
      <SignedIn why={tr('Sign in to protect your account.')}><TwoStep /></SignedIn>
    </Screen>
  );
}
