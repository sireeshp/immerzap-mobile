/** People you blocked, with a way back. */
import { api } from '@/api/http';
import { Button, Card, Empty, go, Loading, Problem, Screen, SignedIn } from '@/components/ui';
import { enc, useAct, useBlockedPeople } from '@/social/api';

function List() {
  const blocked = useBlockedPeople();
  const act = useAct('blocked', 'profile');
  return (
    <>
      <Problem error={blocked.error ?? act.error} />
      {blocked.isLoading ? <Loading /> : null}
      {blocked.data && !blocked.data.length ? <Empty>You haven’t blocked anyone.</Empty> : null}
      {blocked.data?.map(p => (
        <Card key={p.userId} title={p.displayName || (p.handle ? `@${p.handle}` : 'Fan')} onPress={() => go(`/people/${enc(p.userId)}`)}>
          <Button secondary label="UNBLOCK" busy={act.isPending} onPress={() => act.mutate(() => api(`/users/${enc(p.userId)}/block`, { method: 'DELETE' }))} />
        </Card>
      ))}
    </>
  );
}

export default function BlockedScreen() {
  return (
    <Screen title="Blocked people">
      <SignedIn why="Sign in to see who you blocked."><List /></SignedIn>
    </Screen>
  );
}
