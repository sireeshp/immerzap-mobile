/** Change the email or phone on the account. A code sent to the new one confirms it. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { Body, Button, Field, Heading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { tr } from '@/i18n/tr';

function Change({ kind, current, onDone }: { kind: 'email' | 'phone'; current?: string | null; onDone: () => void }) {
  const [value, setValue] = useState('');
  const [code, setCode] = useState('');
  const send = useMutation({
    mutationFn: () => api<{ challengeId?: string } | null>(`/me/${kind}`, { body: kind === 'email' ? { newEmail: value.trim() } : { newPhone: value.trim() } }),
  });
  const confirm = useMutation({
    // The server names the code it sent; an older one only knows the code.
    mutationFn: () => (send.data?.challengeId ? api(`/me/${kind}/confirm`, { body: { challengeId: send.data.challengeId, code: code.trim() } }) : api(`/me/${kind}/verify`, { body: { code: code.trim() } })),
    onSuccess: async () => {
      setValue('');
      setCode('');
      send.reset();
      await refreshAccount().catch(() => undefined);
      onDone();
    },
  });
  const valid = kind === 'email' ? /^\S+@\S+\.\S+$/.test(value.trim()) : /^\+[1-9]\d{6,14}$/.test(value.trim());

  return (
    <>
      <Heading>{kind === 'email' ? 'Email' : 'Phone'}</Heading>
      <Body>{current || 'None yet'}</Body>
      <Field
        label={kind === 'email' ? 'New email' : 'New phone, with country code'} value={value}
        onChangeText={v => { setValue(v); send.reset(); confirm.reset(); }}
        autoCapitalize="none" keyboardType={kind === 'email' ? 'email-address' : 'phone-pad'}
      />
      <Button secondary label={send.isSuccess ? 'SEND ANOTHER CODE' : 'SEND CODE'} disabled={!valid} busy={send.isPending} onPress={() => send.mutate()} />
      {send.isSuccess ? (
        <>
          <Muted>{`Enter the code sent to ${value.trim()}.`}</Muted>
          <Field label={tr('Code')} value={code} onChangeText={setCode} keyboardType="number-pad" />
          <Button label={tr('CONFIRM')} disabled={code.trim().length < 4} busy={confirm.isPending} onPress={() => confirm.mutate()} />
        </>
      ) : null}
      {confirm.isSuccess ? <Muted>{tr('Saved.')}</Muted> : null}
      <Problem error={send.error ?? confirm.error} />
    </>
  );
}

function Details() {
  const account = useQuery({ queryKey: ['account'], queryFn: () => api<{ email?: string | null; phone?: string | null }>('/me/account') });
  return (
    <>
      <Problem error={account.error} />
      <Change kind="email" current={account.data?.email} onDone={account.refetch} />
      <Change kind="phone" current={account.data?.phone} onDone={account.refetch} />
    </>
  );
}

export default function DetailsScreen() {
  return (
    <Screen title={tr('Email and phone')}>
      <SignedIn why={tr('Sign in to change your details.')}><Details /></SignedIn>
    </Screen>
  );
}
