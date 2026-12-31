/** The website's footer. Its own file so the shared screen pieces can use it without a loop through the header. */
import { Link, type Href } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { appRoute, useNavigation } from '@/api/navigation';
import { useExperience } from '@/play/betMode';
import { InstallLink } from '@/web/install';
import { colors, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

const isWeb = Platform.OS === 'web';

const FOOTER: [string, string][] = [
  ['/', 'Home'], ['/live', 'Live'], ['/passes', 'Event passes'], ['/account/plans', 'Plans'],
  ['/wellbeing', 'Safer play'], ['/account/privacy', 'Privacy'], ['/report', 'Report a problem'],
];

export function WebFooter() {
  const exp = useExperience();
  const betting = exp.mode === 'bet' && exp.money && !exp.legacy;
  const server = useNavigation()?.web?.footer;
  if (!isWeb) return null;
  return (
    <View style={styles.footer} role="contentinfo">
      <View style={styles.footerLinks}>
        {(server?.length ? server.filter(i => i.route || i.url).map((i): [string, string] => [i.route ? appRoute(i.route) : i.url!, i.label]) : FOOTER).map(([path, label]) => <Link key={path + label} href={path as Href} style={styles.footerLink}>{path === '/wellbeing' && !betting ? 'Parental controls' : label}</Link>)}
        <InstallLink />
      </View>
      <Text style={styles.small}>{tr('Immerzap — live sports, entertainment and immersive experiences.')}</Text>
    </View>
  );
}


const styles = StyleSheet.create({
  footer: { marginTop: spacing.xxl, borderTopWidth: 1, borderTopColor: colors.border, padding: spacing.l, gap: spacing.m, alignItems: 'center' },
  footerLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.l, justifyContent: 'center' },
  footerLink: { color: colors.textMuted, fontSize: sizes.s },
  small: { color: colors.textDim, fontSize: sizes.xs },
});
