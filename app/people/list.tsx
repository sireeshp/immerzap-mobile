/** Followers or following. */
import { useLocalSearchParams } from 'expo-router';
import { Button, Card, go, Loading, Muted, Problem, Screen } from '@/components/ui';
import { enc, usePages } from '@/social/api';
import { tr } from '@/i18n/tr';

interface Person { userId: string; handle?: string | null; displayName?: string }

export default function PeopleScreen() {
  const { userId, kind } = useLocalSearchParams<{ userId: string; kind: 'followers' | 'following' }>();
  const list = usePages<Person>([kind, userId, 'pages'], `/users/${enc(userId)}/${kind}`);

  return (
    <Screen title={kind === 'followers' ? 'Followers' : 'Following'} list={{
      data: list.items,
      key: p => p.userId,
      render: p => <Card icon="person" title={p.displayName ?? 'Fan'} detail={p.handle ? `@${p.handle}` : null} onPress={() => go(`/people/${enc(p.userId)}`)} />,
      onEnd: () => { if (list.hasNextPage && !list.isFetchingNextPage) list.fetchNextPage(); },
      empty: list.data ? <Muted>{tr('No one yet.')}</Muted> : null,
      footer: list.hasNextPage ? <Button secondary label={tr('MORE')} busy={list.isFetchingNextPage} onPress={() => list.fetchNextPage()} /> : null,
    }}>
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error} />
    </Screen>
  );
}
