/** Send money from your wallet to a person. The server can switch this off. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from 'react-native';
import { useAccess } from '@/api/access';
import { useFeatures } from '@/api/client';
import { api, ApiError } from '@/api/http';
import { useSession } from '@/state/session';
import { Button, Chip, go, money, Muted, Problem, requireSignIn, Wrap } from './ui';

const AMOUNTS = [100, 200, 500, 1000];

export function Tip({ recipientId, name }: { recipientId: string; name: string }) {
  const { signedIn } = useSession();
  const features = useFeatures();
  const access = useAccess();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const send = useMutation({
    mutationFn: (amount: number) => api('/tips', { body: { recipientId, amount_minor_units: amount } }),
    onSuccess: () => { setOpen(false); client.invalidateQueries({ queryKey: ['wallet'] }); },
  });
  if (features.tips === false || access.tips?.show === false) return null;

  const confirm = (amount: number) => Alert.alert(`Tip ${name} ${money(amount)}?`, 'It comes out of your wallet and cannot be taken back.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Send', onPress: () => send.mutate(amount) },
  ]);

  return (
    <>
      <Button secondary label="SEND A TIP" busy={send.isPending} onPress={() => { send.reset(); if (requireSignIn(signedIn)) setOpen(!open); }} />
      {open ? <Wrap>{AMOUNTS.map(a => <Chip key={a} label={money(a)} disabled={send.isPending} onPress={() => confirm(a)} />)}</Wrap> : null}
      {send.isSuccess ? <Muted>Tip sent.</Muted> : null}
      <Problem error={send.error} />
      {send.error instanceof ApiError && send.error.status === 402 ? <Button secondary label="OPEN WALLET" onPress={() => go('/people/wallet')} /> : null}
    </>
  );
}
