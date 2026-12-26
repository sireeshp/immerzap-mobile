/** Confirm the region you are using the app from. */
import { LocationAck } from '@/components/LocationAck';
import { Screen, SignedIn } from '@/components/ui';
import { tr } from '@/i18n/tr';

export default function LocationScreen() {
  return (
    <Screen title={tr('Your location')}>
      <SignedIn why={tr('Sign in to confirm your location.')}><LocationAck /></SignedIn>
    </Screen>
  );
}
