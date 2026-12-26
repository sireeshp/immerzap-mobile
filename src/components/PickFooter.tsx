/** The line under every set of picks: what the server says about this mode, and the way to responsible play when money is in. */
import { StyleSheet, Text, View } from 'react-native';
import { go } from '@/components/ui';
import { useT } from '@/i18n/t';
import { useExperience } from '@/play/betMode';
import { colors, sizes, spacing } from '@/theme/tokens';

export function PickFooter() {
  const exp = useExperience();
  const t = useT();
  const bet = exp.mode === 'bet' && !exp.legacy;
  const text = exp.disclosure?.text ?? (bet ? undefined : t('app.picks.free_footer', 'Picks are free and use points, not money.'));
  if (!text && !bet) return null;
  return (
    <View style={styles.foot}>
      {text ? <Text style={styles.text}>{text}</Text> : null}
      {bet ? <Text style={[styles.text, styles.link]} accessibilityRole="link" onPress={() => go('/betting/responsible')}>{t('app.picks.responsible', 'Responsible play')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  foot: { gap: 4, paddingTop: spacing.s },
  text: { color: colors.textMuted, fontSize: sizes.xs, textAlign: 'center' },
  link: { color: colors.brand, fontWeight: '700' },
});
