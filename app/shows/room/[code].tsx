/** A game-show room from lobby to results. */
import { useRouteParams } from '@/components/sheetContext';
import { swap } from '@/components/ui';
import { Button, Muted, Screen, SignedIn } from '@/components/ui';
import { ROOM_WIDTH, RoomPlay } from '@/shows/RoomPlay';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

export default function ShowRoomScreen() {
  const { code, night } = useRouteParams<{ code: string; night?: string }>();
  const { signedIn } = useSession();
  return (
    <Screen title={tr('Game room')} fill={signedIn} wide={ROOM_WIDTH}>
      <SignedIn why={tr('Sign in to play.')}>
        <RoomPlay key={code} code={code} nightId={night} />
      </SignedIn>
    </Screen>
  );
}

/** If a room screen ever fails to draw, say so and offer a way out instead of a blank page. The game itself carries on on the server. */
export function ErrorBoundary({ retry }: { error: Error; retry: () => Promise<void> }) {
  return (
    <Screen title={tr('Game room')}>
      <Muted>{tr('This screen hit a problem. Your game carries on. Try again or go back to the games.')}</Muted>
      <Button label={tr('TRY AGAIN')} onPress={() => { void retry(); }} />
      <Button secondary label={tr('BACK TO GAMES')} onPress={() => swap('/shows')} />
    </Screen>
  );
}
