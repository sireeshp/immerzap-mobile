/** People you blocked, with a way back. */
import { api } from '@/api/http';
import { Button, Card, Empty, go, Loading, Problem, Screen, SignedIn } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct, useBlockedPeople } from '@/social/api';
import { tr } from '@/i18n/tr';

function BlockedBody() {
  const blocked = useBlockedPeople();
  const act = useAct('blocked', 'profile');
  return (
    <Screen title={tr('Blocked people')} list={{
      data: blocked.data ?? [],
      key: p => p.userId,
      render: p => (
        <Card title={p.displayName || (p.handle ? `@${p.handle}` : 'Fan')} onPress={() => go(`/people/${enc(p.userId)}`)}>
          <Button secondary label={tr('UNBLOCK')} busy={act.isPending} onPress={() => act.mutate(() => api(`/users/${enc(p.userId)}/block`, { method: 'DELETE' }))} />
        </Card>
      ),
      empty: blocked.data ? <Empty>{tr('You haven’t blocked anyone.')}</Empty> : null,
    }}>
      <Problem error={blocked.error ?? act.error} />
      {blocked.isLoading ? <Loading /> : null}
    </Screen>
  );
}

export default function BlockedScreen() {
  const { signedIn, ready } = useSession();
  if (ready && signedIn) return <BlockedBody />;
  return (
    <Screen title={tr('Blocked people')}>
      <SignedIn why={tr('Sign in to see who you blocked.')}><></></SignedIn>
    </Screen>
  );
}
