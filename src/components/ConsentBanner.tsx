/** Asks once, before anything about how the app is used is collected. */
import { column, COLUMN } from '@/theme/roomy';
import { StyleSheet, View } from 'react-native';
import { setAnalyticsChoice, useAnalyticsChoice } from '@/state/consent';
import { spacing } from '@/theme/tokens';
import { Button, Card, go } from './ui';
import { tr } from '@/i18n/tr';

export function ConsentBanner() {
  if (useAnalyticsChoice() !== undefined) return null;
  // Saved on the phone even if the account cannot be reached.
  const answer = (yes: boolean) => { setAnalyticsChoice(yes).catch(() => undefined); };
  return (
    <View style={[styles.box, column(COLUMN)]}>
      <Card title={tr('Help improve Immerzap?')} detail={tr('May we record how you use the app, including which adverts and offers you see? You can change this under Account, Privacy.')}>
        <Button label={tr('ALLOW')} onPress={() => answer(true)} />
        <Button secondary label={tr('NO THANKS')} onPress={() => answer(false)} />
        <Button secondary label={tr('PRIVACY SETTINGS')} onPress={() => go('/account/privacy')} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({ box: { paddingHorizontal: spacing.l, paddingBottom: spacing.m } });
