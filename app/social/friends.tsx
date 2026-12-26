/** People you follow who follow you back, who are online now. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Card, Empty, go, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc } from '@/social/api';
import { personName, type Person } from '@/social/PeoplePicker';
import { tr } from '@/i18n/tr';

type Friend = Person & { activity?: { type: string; name?: string | null } | null };

function FriendsBody() {
  const friends = useQuery({ queryKey: ['friends-online'], queryFn: () => api<{ items: Friend[] }>('/me/friends/online'), refetchInterval: 30_000 });
  useLeaveIfDisabled(friends.error);
  return (
    <Screen title={tr('Friends online')} list={{
      data: friends.data?.items ?? [],
      key: f => f.userId,
      render: f => (
        <Card icon="circle" title={personName(f)} detail={f.activity?.name ? `In ${f.activity.name}` : 'Online'}
          onPress={() => go(`/people/${enc(f.userId)}`)} />
      ),
      empty: friends.data ? <Empty>{tr('No friends online right now.')}</Empty> : null,
    }}>
      <Muted>{tr('People you follow who follow you back.')}</Muted>
      {friends.isLoading ? <Loading /> : null}
      <Problem error={friends.error} />
    </Screen>
  );
}

export default function FriendsScreen() {
  const { signedIn, ready } = useSession();
  if (ready && signedIn) return <FriendsBody />;
  return (
    <Screen title={tr('Friends online')}>
      <SignedIn why={tr('Sign in to see your friends.')}><></></SignedIn>
    </Screen>
  );
}
