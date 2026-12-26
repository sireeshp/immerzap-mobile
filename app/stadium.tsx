/** Your virtual stadium, or a friend's (`?userId=`) where you can leave messages. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useDigitalCheckout } from '@/api/access';
import { api } from '@/api/http';
import { Body, Button, Card, Field, Heading, Loading, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled } from '@/components/ui';
import { openPayment } from '@/shop/api';
import { enc, when } from '@/social/api';
import { tr } from '@/i18n/tr';

interface Stadium { level: number; ownedUpgradeIds: string[]; graffiti?: { from: string; text: string; at?: string }[] }
interface Upgrade { id: string; label: string; description?: string; priceMinor: number; currency?: string; previewUrl?: string | null }

function Mine() {
  const client = useQueryClient();
  const paid = useDigitalCheckout();
  const stadium = useQuery({ queryKey: ['stadium'], queryFn: () => api<Stadium>('/me/stadium') });
  const catalogue = useQuery({ queryKey: ['stadium-catalogue'], queryFn: () => api<{ upgrades: Upgrade[] }>('/stadium/catalogue') });
  const reload = () => client.invalidateQueries({ queryKey: ['stadium'] });
  const buy = useMutation({
    mutationFn: async (body: { upgradeId: string; useImrz: boolean }) => {
      const res = await api<{ ok?: boolean; checkoutUrl?: string }>('/stadium/upgrade', { body: { ...body, hosted: true } });
      if (res?.ok === false) await openPayment(res.checkoutUrl);
    },
    onSettled: reload,
  });
  useEffect(() => {
    const back = AppState.addEventListener('change', s => { if (s === 'active') reload(); });
    return () => back.remove();
  }, []);
  useLeaveIfDisabled(stadium.error, catalogue.error);

  return (
    <>
      {stadium.isLoading ? <Loading /> : null}
      <Problem error={stadium.error ?? catalogue.error ?? buy.error} />
      {stadium.data ? <Body>{`Level ${stadium.data.level}`}</Body> : null}
      <Heading>{tr('Upgrades')}</Heading>
      {catalogue.data?.upgrades.map(u => (
        <Card key={u.id} image={u.previewUrl} title={u.label} detail={u.description}>
          {stadium.data?.ownedUpgradeIds.includes(u.id) ? <Muted>{tr('Yours')}</Muted>
            : paid ? (
              <>
                <Button label={`BUY BY CARD · ${money(u.priceMinor, u.currency)}`} busy={buy.isPending} onPress={() => buy.mutate({ upgradeId: u.id, useImrz: false })} />
                <Button secondary label={tr('PAY FROM WALLET')} busy={buy.isPending} onPress={() => buy.mutate({ upgradeId: u.id, useImrz: true })} />
              </>
            ) : <Muted>{tr('Not sold in the app.')}</Muted>}
        </Card>
      ))}
    </>
  );
}

function Theirs({ userId }: { userId: string }) {
  const client = useQueryClient();
  const [text, setText] = useState('');
  const stadium = useQuery({ queryKey: ['stadium', userId], queryFn: () => api<Stadium>(`/users/${enc(userId)}/stadium`) });
  const leave = useMutation({
    mutationFn: (kind: 'graffiti' | 'mailbox') => api(`/users/${enc(userId)}/stadium/${kind}`, { body: { text: text.trim() } }),
    onSuccess: () => { setText(''); return client.invalidateQueries({ queryKey: ['stadium', userId] }); },
  });
  useLeaveIfDisabled(stadium.error);

  return (
    <>
      {stadium.isLoading ? <Loading /> : null}
      <Problem error={stadium.error ?? leave.error} />
      {stadium.data ? <Body>{`Level ${stadium.data.level}`}</Body> : null}
      <Heading>{tr('Wall')}</Heading>
      {stadium.data && !stadium.data.graffiti?.length ? <Muted>{tr('Nothing on the wall yet.')}</Muted> : null}
      {stadium.data?.graffiti?.slice(-20).reverse().map((g, i) => <Card key={`${g.at}-${i}`} title={g.text} detail={when(g.at)} />)}
      <Field label={tr('Your message')} value={text} onChangeText={v => { setText(v); leave.reset(); }} maxLength={280} />
      <Button label={tr('WRITE ON THE WALL')} disabled={!text.trim()} busy={leave.isPending} onPress={() => leave.mutate('graffiti')} />
      <Button secondary label={tr('LEAVE A PREDICTION')} disabled={!text.trim()} busy={leave.isPending} onPress={() => leave.mutate('mailbox')} />
      {leave.isSuccess ? <Muted>{tr('Sent.')}</Muted> : null}
    </>
  );
}

export default function StadiumScreen() {
  const { userId } = useLocalSearchParams<{ userId?: string }>();
  return (
    <Screen title={userId ? 'Their stadium' : 'My stadium'}>
      <SignedIn why={tr('Sign in to see stadiums.')}>{userId ? <Theirs userId={userId} /> : <Mine />}</SignedIn>
    </Screen>
  );
}
