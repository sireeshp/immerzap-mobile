/** A hosted match. */
import { useLocalSearchParams } from 'expo-router';
import { Screen, SignedIn } from '@/components/ui';
import { HostPlay } from '@/host/Session';
import { tr } from '@/i18n/tr';

export default function HostSessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen title={tr('Match host')}>
      <SignedIn why={tr('Sign in to join.')}><HostPlay id={id} /></SignedIn>
    </Screen>
  );
}
