/** People you follow who follow you back, who are online now. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Card, Empty, go, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled } from '@/components/ui';
import { enc } from '@/social/api';
import { personName, type Person } from '@/social/PeoplePicker';

type Friend = Person & { activity?: { type: string; name?: string | null } | null };

function Friends() {
  const friends = useQuery({ queryKey: ['friends-online'], queryFn: () => api<{ items: Friend[] }>('/me/friends/online'), refetchInterval: 30_000 });
  useLeaveIfDisabled(friends.error);
  return (
    <>
      <Muted>People you follow who follow you back.</Muted>
      {friends.isLoading ? <Loading /> : null}
      <Problem error={friends.error} />
      {friends.data && !friends.data.items.length ? <Empty>No friends online right now.</Empty> : null}
      {friends.data?.items.map(f => (
        <Card key={f.userId} icon="circle" title={personName(f)} detail={f.activity?.name ? `In ${f.activity.name}` : 'Online'}
          onPress={() => go(`/people/${enc(f.userId)}`)} />
      ))}
    </>
  );
}

export default function FriendsScreen() {
  return (
    <Screen title="Friends online">
      <SignedIn why="Sign in to see your friends."><Friends /></SignedIn>
    </Screen>
  );
}
