/** A game-show room from lobby to results. */
import { useLocalSearchParams } from 'expo-router';
import { Screen, SignedIn } from '@/components/ui';
import { RoomPlay } from '@/shows/RoomPlay';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

export default function ShowRoomScreen() {
  const { code, night } = useLocalSearchParams<{ code: string; night?: string }>();
  const { signedIn } = useSession();
  return (
    <Screen title={tr('Game room')} fill={signedIn}>
      <SignedIn why={tr('Sign in to play.')}>
        <RoomPlay key={code} code={code} nightId={night} />
      </SignedIn>
    </Screen>
  );
}
