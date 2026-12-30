/** The Apple, Google and Meta accounts that can sign in to this one. */
import { useQuery } from '@tanstack/react-query';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { api } from '@/api/http';
import { appleToken, googleAvailable, googleToken } from '@/auth/signIn';
import { Button, Card, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { useAct } from '@/social/api';
import { tr } from '@/i18n/tr';

const PROVIDERS = [['apple', 'Apple'], ['google', 'Google'], ['meta', 'Meta']] as const;

function Accounts() {
  const account = useQuery({ queryKey: ['account'], queryFn: () => api<{ email?: string; connectedAccounts: Record<string, boolean> }>('/me/account') });
  const [apple, setApple] = useState(false);
  const act = useAct('account');
  useEffect(() => { AppleAuthentication.isAvailableAsync().then(setApple).catch(() => undefined); }, []);

  // Meta has no sign-in on phones, so it can only be removed here.
  const getToken: Record<string, (() => Promise<string | null>) | undefined> = {
    apple: apple ? appleToken : undefined,
    google: googleAvailable ? googleToken : undefined,
  };
  const link = (provider: string) => act.mutate(async () => {
    try {
      const token = await getToken[provider]!();
      if (token) await api(`/me/connected-accounts/${provider}`, { body: { token } });
    } catch (e) {
      if ((e as { code?: string }).code !== 'ERR_REQUEST_CANCELED') throw e;
    }
  });
  const unlink = (provider: string, name: string) => Alert.alert(
    `Disconnect ${name}?`, 'Make sure you can still sign in another way, such as with your email and a password.',
    [{ text: 'Cancel', style: 'cancel' }, { text: 'Disconnect', style: 'destructive', onPress: () => act.mutate(() => api(`/me/connected-accounts/${provider}`, { method: 'DELETE' })) }],
  );

  const shown = PROVIDERS.filter(([id]) => account.data?.connectedAccounts[id] || getToken[id]);
  if (!account.data) return account.error ? <Problem error={account.error} /> : <Loading />;
  return (
    <>
      <Muted>{tr('Link your Apple or Google account so you can sign in to this account with one tap, without a password.')}</Muted>
      {account.data.email ? <Muted>{`${tr('Signed in as')} ${account.data.email}`}</Muted> : null}
      <Problem error={act.error} />
      {shown.length === 0 ? <Muted>{tr('Nothing to connect on the website. Open the Immerzap app on your phone to link Apple or Google, and any you link there will show here.')}</Muted> : null}
      {PROVIDERS.map(([id, name]) => {
        const linked = account.data!.connectedAccounts[id];
        if (!linked && !getToken[id]) return null;
        return (
          <Card key={id} title={name} detail={linked ? 'Connected' : 'Not connected'}>
            <Button secondary label={linked ? 'DISCONNECT' : 'CONNECT'} busy={act.isPending} onPress={() => (linked ? unlink(id, name) : link(id))} />
          </Card>
        );
      })}
    </>
  );
}

export default function ConnectedScreen() {
  return (
    <Screen title={tr('Connected accounts')}>
      <SignedIn why={tr('Sign in to manage connected accounts.')}><Accounts /></SignedIn>
    </Screen>
  );
}
