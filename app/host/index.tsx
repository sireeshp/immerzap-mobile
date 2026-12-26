/** Start a hosted session for a match, or join a friend's with their code. `?watchCode=` ties it to a watch party. */
import { router, useLocalSearchParams } from 'expo-router';
import { Muted, Screen, SignedIn } from '@/components/ui';
import { StartHost } from '@/host/Start';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';

export default function HostScreen() {
  const { watchCode } = useLocalSearchParams<{ watchCode?: string }>();
  return (
    <Screen title={tr('Match host')}>
      <Muted>{tr('One host for you and your friends through the match: predictions, quizzes and what is happening. No money involved.')}</Muted>
      <SignedIn why={tr('Sign in to use the match host.')}>
        <StartHost watchCode={watchCode} onOpen={s => router.push(`/host/${enc(s.sessionId)}` as never)} />
      </SignedIn>
    </Screen>
  );
}
