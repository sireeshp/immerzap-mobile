/** Tells a guest what an account adds. Nothing is shown to someone signed in. */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFeatures } from '@/api/client';
import { Body, Button, go, Muted } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, spacing } from '@/theme/tokens';

// "Not now" lasts until the app is next started.
let dismissed = false;

export function SyncHint({ dismissable }: { dismissable?: boolean }) {
  const { signedIn } = useSession();
  const features = useFeatures();
  const [hidden, setHidden] = useState(dismissed);
  if (signedIn || (dismissable && hidden)) return null;
  // Switched off by an admin: no prompting, but the Account screen keeps its way in.
  if (features.signin_hint === false) return dismissable ? null : <Button label="SIGN IN" onPress={() => go('/sign-in')} />;
  return (
    <View style={styles.box}>
      <Body>Sign in to sync and pick up on any device.</Body>
      <Muted>{`Your watching is saved on this phone only. With an account you can also link a headset or TV, keep favourites and purchases${features.social ? ', and chat and play with friends' : ''}.`}</Muted>
      <Button label="SIGN IN" onPress={() => go('/sign-in')} />
      {dismissable ? <Button secondary label="NOT NOW" onPress={() => { dismissed = true; setHidden(true); }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.l, gap: spacing.s },
});
