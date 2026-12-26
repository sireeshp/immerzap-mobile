/** Someone's public profile: follow, message, report, block. */
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { Alert, Linking } from 'react-native';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, go, Heading, Loading, Muted, Problem, requireSignIn, Screen, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { Tip } from '@/components/Tip';
import { enc, useAct } from '@/social/api';
import { threadWith } from '@/social/dm';
import { tr } from '@/i18n/tr';

export interface Profile {
  userId: string; handle?: string | null; displayName?: string; bio?: string | null; avatarUrl?: string | null;
  links?: (string | { url?: string })[]; stats?: { followers: number; following: number };
  isSelf: boolean; isFollowing: boolean; isBlocked: boolean;
  /** Set when the person keeps their profile private (or to followers): only name, handle and picture come back. */
  restricted?: boolean;
}

export default function ProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { signedIn } = useSession();
  const profile = useQuery({ queryKey: ['profile', id], queryFn: () => api<Profile>(`/users/${enc(id)}`) });
  const act = useAct('profile', 'blocked', 'following', 'followers');
  // Empty when they keep their activity to themselves.
  const activity = useQuery({ queryKey: ['activity', id], queryFn: () => api<{ items: { postId: string; text?: string; at?: string }[] }>(`/users/${enc(id)}/activity`) });
  const p = profile.data;
  const name = p?.displayName ?? 'Fan';
  const send = (path: string, method: 'POST' | 'DELETE') =>
    requireSignIn(signedIn) && act.mutate(() => api(`/users/${enc(id)}/${path}`, { method }));

  const block = () => Alert.alert(`Block ${name}?`, 'You can unblock them later from this profile or under Privacy.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Block', style: 'destructive', onPress: () => send('block', 'POST') },
  ]);

  return (
    <Screen title={name} list={{
      data: p && !p.isBlocked ? activity.data?.items ?? [] : [],
      key: a => a.postId,
      render: a => <Card icon="forum" title={a.text || 'Picture'} onPress={() => go(`/social/post/${enc(a.postId)}`)} />,
    }}>
      {profile.isLoading ? <Loading /> : null}
      <Problem error={profile.error ?? act.error} />
      {p ? (
        <>
          {p.avatarUrl ? <Image source={p.avatarUrl} style={{ width: 96, height: 96, borderRadius: 48 }} /> : null}
          {p.handle ? <Muted>@{p.handle}</Muted> : null}
          {p.restricted ? <Muted>{tr('This profile is private.')}</Muted> : null}
          {p.bio ? <Body>{p.bio}</Body> : null}
          {p.links?.map(l => (typeof l === 'string' ? l : l.url)).filter((u): u is string => !!u?.startsWith('https://'))
            .map(url => <Card key={url} icon="link" title={url} onPress={() => Linking.openURL(url)} />)}
          {p.restricted || !p.stats ? null : <Wrap>
            <Chip label={`${p.stats.followers} followers`} onPress={() => go(`/people/list?userId=${enc(id)}&kind=followers`)} />
            <Chip label={`${p.stats.following} following`} onPress={() => go(`/people/list?userId=${enc(id)}&kind=following`)} />
          </Wrap>}
          {p.isSelf ? (
            <Button label={tr('EDIT PROFILE')} onPress={() => go('/people/me')} />
          ) : p.isBlocked ? (
            <>
              <Muted>{tr('You blocked this person.')}</Muted>
              <Button secondary label={tr('UNBLOCK')} busy={act.isPending} onPress={() => send('block', 'DELETE')} />
            </>
          ) : (
            <>
              <Button label={p.isFollowing ? 'UNFOLLOW' : 'FOLLOW'} busy={act.isPending} onPress={() => send('follow', p.isFollowing ? 'DELETE' : 'POST')} />
              <Button secondary label={tr('MESSAGE')} busy={act.isPending}
                onPress={() => requireSignIn(signedIn) && act.mutate(() => threadWith(id, name).then(t => go(`/social/thread/${enc(t)}?name=${enc(name)}`)))} />
              <Tip recipientId={id} name={name} />
              <Button secondary label={tr('THEIR STADIUM')} onPress={() => requireSignIn(signedIn) && go(`/stadium?userId=${enc(id)}`)} />
              <Button secondary label={tr('REPORT')} onPress={() => go(`/report?userId=${enc(id)}&name=${enc(name)}`)} />
              <Button secondary label={tr('BLOCK')} onPress={() => requireSignIn(signedIn) && block()} />
            </>
          )}
          {!p.isBlocked && activity.data?.items.length ? <Heading>{tr('Recent posts')}</Heading> : null}
        </>
      ) : null}
    </Screen>
  );
}
