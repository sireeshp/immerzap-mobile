/** Confirm the region you are using the app from. */
import { LocationAck } from '@/components/LocationAck';
import { Screen, SignedIn } from '@/components/ui';

export default function LocationScreen() {
  return (
    <Screen title="Your location">
      <SignedIn why="Sign in to confirm your location."><LocationAck /></SignedIn>
    </Screen>
  );
}
