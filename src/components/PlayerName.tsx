/** Another person's name. Tapping it offers their profile, Report and Block. */
import { Alert, Platform, Pressable } from 'react-native';
import { api } from '@/api/http';
import { queryClient } from '@/api/queryClient';
import { Body, go } from '@/components/ui';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

export function PlayerName({ userId, name, before = '', after = '' }: {
  userId: string; name: string; before?: string; after?: string;
}) {
  const { user } = useSession();
  if (userId === user?.userId) return <Body>{before}{tr('You')}{after}</Body>;

  const block = () => Alert.alert(`Block ${name}?`, 'You can unblock them later under Account, Privacy.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Block',
      style: 'destructive',
      onPress: () => {
        api(`/users/${encodeURIComponent(userId)}/block`, { method: 'POST' })
          .then(() => {
            queryClient.invalidateQueries({ queryKey: ['blocked'] });
            Alert.alert('Blocked', `You blocked ${name}.`);
          })
          .catch(e => Alert.alert('Block', e.message));
      },
    },
  ]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Profile, report or block"
      onPress={() => Alert.alert(name, undefined, [
        { text: 'Profile', onPress: () => go(`/people/${encodeURIComponent(userId)}`) },
        { text: 'Report', onPress: () => go(`/report?userId=${encodeURIComponent(userId)}&name=${encodeURIComponent(name)}`) },
        { text: 'Block', style: 'destructive', onPress: block },
        // Android shows three buttons at most; there, tapping outside cancels.
        ...(Platform.OS === 'android' ? [] : [{ text: 'Cancel', style: 'cancel' as const }]),
      ], { cancelable: true })}
    >
      <Body>{before}{name}{after}</Body>
    </Pressable>
  );
}
