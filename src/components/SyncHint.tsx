/** Tells a guest what an account adds. Nothing is shown to someone signed in. */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useGate } from '@/api/gate';
import { Body, Button, go, Muted } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

// "Not now" lasts until the app is next started.
let dismissed = false;

export function SyncHint({ dismissable }: { dismissable?: boolean }) {
  const { signedIn } = useSession();
  const gate = useGate();
  const [hidden, setHidden] = useState(dismissed);
  if (signedIn || (dismissable && hidden)) return null;
  // Switched off by an admin: no prompting, but the Account screen keeps its way in.
  if (!gate('signin_hint')) return dismissable ? null : <Button label={tr('SIGN IN')} onPress={() => go('/sign-in')} />;
  return (
    <View style={styles.box}>
      <Body>{tr('Sign in to sync and pick up on any device.')}</Body>
      <Muted>{`Your watching is saved on this phone only. With an account you can also link a headset or TV, keep favourites and purchases${gate('social') ? ', and chat and play with friends' : ''}.`}</Muted>
      <Button label={tr('SIGN IN')} onPress={() => go('/sign-in')} />
      {dismissable ? <Button secondary label={tr('NOT NOW')} onPress={() => { dismissed = true; setHidden(true); }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.l, gap: spacing.s },
});
