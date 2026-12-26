/**
 * Wallet balance, adding money, and history. Store purchase comes first (shown
 * once the server lists wallet products). Card payment on a web page is off
 * unless the server's `wallet_card_topup` switch turns it on for this person.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import { useAccess } from '@/api/access';
import { buyProduct, loadStoreItems } from '@/purchases/store';
import { openPayment } from '@/shop/api';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, Heading, Loading, money, Muted, Problem, Screen, SignedIn, Empty, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { usePages, when } from '@/social/api';
import { tr } from '@/i18n/tr';

interface Entry { id: string; kind: string; asset?: string; amount_minor_units: number; currency?: string; description?: string; created_at: string }

interface Topup { checkoutUrl?: string; total_minor_units?: number; fee_minor_units?: number; walletCredit_minor_units?: number; currency?: string }

// US dollars in cents; the wallet holds no other currency.
const CARD_AMOUNTS = [500, 1000, 2000, 5000];

function AddMoney() {
  const access = useAccess();
  const client = useQueryClient();
  // Off unless switched on: the stores only allow this in some countries.
  const card = access.wallet_card_topup?.show === true && access.wallet_topup?.show !== false;
  const packs = useQuery({ queryKey: ['wallet-packs'], queryFn: () => loadStoreItems('wallet') });
  const reload = () => Promise.all(['wallet', 'wallet-history'].map(key => client.invalidateQueries({ queryKey: [key] })));

  const payByCard = useMutation({
    mutationFn: async (amount: number) => {
      const t = await api<Topup>('/wallet/topup', { body: { amount_minor_units: amount, currency: 'USD', hosted: true } });
      // The card fee is shown, with what reaches the wallet, before any payment page opens.
      if (t.fee_minor_units) {
        const pay = await new Promise<boolean>(resolve => Alert.alert(
          `Pay ${money(t.total_minor_units ?? amount, t.currency)}?`,
          `Includes a ${money(t.fee_minor_units!, t.currency)} card fee. ${money(t.walletCredit_minor_units ?? amount, t.currency)} is added to your wallet.`,
          [{ text: 'Cancel', style: 'cancel', onPress: () => resolve(false) }, { text: 'Continue', onPress: () => resolve(true) }],
          { onDismiss: () => resolve(false) },
        ));
        if (!pay) return false;
      }
      await openPayment(t.checkoutUrl);
      return true;
    },
  });
  const buy = useMutation({ mutationFn: buyProduct, onSettled: reload });

  // The payment page is outside the app, so look again on the way back.
  useEffect(() => {
    const back = AppState.addEventListener('change', state => { if (state === 'active') reload(); });
    return () => back.remove();
  }, []);

  if (!card && !packs.data?.length) return <Muted>{tr('Adding money is not available here.')}</Muted>;
  return (
    <>
      <Heading>{tr('Add money')}</Heading>
      {packs.data?.length ? (
        <>
          <Muted>{tr('Through')} {Platform.OS === 'ios' ? 'the App Store' : 'Google Play'}</Muted>
          <Wrap>{packs.data.map(p => <Chip key={p.sku} label={`${p.name} · ${p.price}`} disabled={buy.isPending} onPress={() => buy.mutate(p.sku)} />)}</Wrap>
        </>
      ) : null}
      {card ? (
        <>
          <Muted>{tr('By card, on a secure payment page')}</Muted>
          <Wrap>{CARD_AMOUNTS.map(a => <Chip key={a} label={money(a)} disabled={payByCard.isPending} onPress={() => payByCard.mutate(a)} />)}</Wrap>
          {payByCard.data ? <Muted>{tr('Your balance updates once the payment is confirmed.')}</Muted> : null}
          <Button secondary label={tr('REFRESH BALANCE')} onPress={reload} />
        </>
      ) : null}
      <Problem error={packs.error ?? buy.error ?? payByCard.error} />
    </>
  );
}

function WalletBody() {
  const wallet = useQuery({ queryKey: ['wallet'], queryFn: () => api<{ balance_minor_units: number; ai_credits: number; currency: string }>('/wallet'), refetchOnMount: 'always' });
  const history = usePages<Entry>(['wallet-history'], '/wallet/transactions');

  return (
    <Screen title={tr('Wallet')} list={{
      data: history.items,
      key: e => e.id,
      render: e => (
        <Card title={e.description || e.kind}
          detail={`${e.asset === 'ai_credits' ? `${e.amount_minor_units} credits` : money(e.amount_minor_units, e.currency)} · ${when(e.created_at)}`} />
      ),
      onEnd: () => { if (history.hasNextPage && !history.isFetchingNextPage) history.fetchNextPage(); },
      empty: history.data ? <Empty>{tr('Nothing yet.')}</Empty> : null,
      footer: history.hasNextPage ? <Button secondary label={tr('MORE')} busy={history.isFetchingNextPage} onPress={() => history.fetchNextPage()} /> : null,
    }}>
      {wallet.isLoading ? <Loading /> : null}
      <Problem error={wallet.error ?? history.error} />
      {wallet.data ? (
        <>
          <Body>{tr('Balance:')} {money(wallet.data.balance_minor_units, wallet.data.currency)}</Body>
          <Body>{tr('AI credits:')} {wallet.data.ai_credits}</Body>
          <AddMoney />
        </>
      ) : null}
      <Heading>{tr('History')}</Heading>
    </Screen>
  );
}

export default function WalletScreen() {
  const { signedIn, ready } = useSession();
  if (ready && signedIn) return <WalletBody />;
  return (
    <Screen title={tr('Wallet')}>
      <SignedIn why={tr('Sign in to see your wallet.')}><></></SignedIn>
    </Screen>
  );
}
