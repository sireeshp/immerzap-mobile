/** A hosted match. */
import { useLocalSearchParams } from 'expo-router';
import { Screen, SignedIn } from '@/components/ui';
import { HostPlay } from '@/host/Session';

export default function HostSessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen title="Match host">
      <SignedIn why="Sign in to join."><HostPlay id={id} /></SignedIn>
    </Screen>
  );
}
