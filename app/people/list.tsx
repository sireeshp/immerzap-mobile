/** Followers or following. */
import { useLocalSearchParams } from 'expo-router';
import { Button, Card, go, Loading, Muted, Problem, Screen } from '@/components/ui';
import { enc, usePages } from '@/social/api';

interface Person { userId: string; handle?: string | null; displayName?: string }

export default function PeopleScreen() {
  const { userId, kind } = useLocalSearchParams<{ userId: string; kind: 'followers' | 'following' }>();
  const list = usePages<Person>([kind, userId, 'pages'], `/users/${enc(userId)}/${kind}`);

  return (
    <Screen title={kind === 'followers' ? 'Followers' : 'Following'}>
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error} />
      {list.data && !list.items.length ? <Muted>No one yet.</Muted> : null}
      {list.items.map(p => (
        <Card key={p.userId} icon="person" title={p.displayName ?? 'Fan'} detail={p.handle ? `@${p.handle}` : null} onPress={() => go(`/people/${enc(p.userId)}`)} />
      ))}
      {list.hasNextPage ? <Button secondary label="MORE" busy={list.isFetchingNextPage} onPress={() => list.fetchNextPage()} /> : null}
    </Screen>
  );
}
