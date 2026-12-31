/** The website's header and footer. Phones keep their tab bar and never draw these. */
import { MaterialIcons } from '@expo/vector-icons';
import { Link, usePathname, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { appRoute, useNavigation } from '@/api/navigation';
import { linksThatFit } from '@/api/nav';
import { HeaderActions, useMoreLinks } from '@/components/HeaderActions';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export const isWeb = Platform.OS === 'web';
/** Narrower than this, the menu folds behind a button. */
const WIDE = 900;

export { useMenu } from '@/web/useMenu';
import { useMenu } from '@/web/useMenu';

function Item({ path, label, on }: { path: string; label: string; on: boolean }) {
  return (
    <Link href={path as Href} style={[styles.link, on && styles.linkOn]} accessibilityState={{ selected: on }}>
      {label}
    </Link>
  );
}

export function TopNav() {
  const { width } = useWindowDimensions();
  const path = usePathname();
  const menu = useMenu();
  const fallback = useMoreLinks();
  const wideMax = useNavigation()?.tabs?.wideMax;
  const serverMore = useNavigation()?.menus?.more?.sections?.flatMap(sec => sec.items).filter(i => i.route && !/\/(account\/(alerts|language)|social\/messages)/.test(i.route));
  const account = serverMore?.length ? serverMore.map(i => ({ label: i.label, path: appRoute(i.route!) })) : fallback;
  const [open, setOpen] = useState(false);
  // The page is built ahead of time without knowing the screen, so it decides once it is running.
  const [running, setRunning] = useState(false);
  useEffect(() => setRunning(true), []);
  useEffect(() => setOpen(false), [path]);
  const wide = !running || width >= WIDE;
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => setMoreOpen(false), [path]);
  const all = menu.map(m => <Item key={m.id} path={m.path} label={m.label} on={path === m.path} />);
  // The hidden links stay in the page so search engines still find them.
  // A wide screen shows every link; More only appears when they would not fit.
  const room = running ? linksThatFit(width, menu.length, wideMax) : menu.length;
  const main = menu.slice(0, room);
  const more = menu.slice(room);
  const moreOn = more.some(m => m.path === path);
  // What does not fit across the top goes into the one More menu on the right, not a second menu.
  const links = wide && more.length ? main.map(m => <Item key={m.id} path={m.path} label={m.label} on={path === m.path} />) : all;

  return (
    <View style={styles.bar} role="banner">
      <View style={styles.inner}>
        <Link href="/" accessibilityLabel={tr('Immerzap home')} style={styles.brand}>
          <Image source={require('../../assets/favicon.png')} style={styles.logo} />
          <Text style={styles.name}>{tr('IMMERZAP')}</Text>
        </Link>
        {wide ? <View style={styles.links} role="navigation">{links}</View> : <View style={{ flex: 1 }} />}
        <HeaderActions wide={wide} menu={wide} overflow={more.map(m => ({ label: m.label, path: m.path, section: m.section, icon: m.icon }))} />
        {wide || isWeb ? null : (
          <Pressable accessibilityRole="button" accessibilityLabel={tr('Menu')} accessibilityState={{ expanded: open }} onPress={() => setOpen(o => !o)}>
            <MaterialIcons name={open ? 'close' : 'menu'} size={28} color={colors.text} />
          </Pressable>
        )}
      </View>
      {!wide && !isWeb && open ? <View style={styles.drop} role="navigation">{all}{account.map(l => <Item key={l.path} path={l.path} label={l.label} on={path === l.path} />)}</View> : null}
    </View>
  );
}

export { WebFooter } from '@/web/Footer';

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.ink, borderBottomWidth: 1, borderBottomColor: colors.border, zIndex: 10 },
  inner: { flexDirection: 'row', alignItems: 'center', gap: spacing.l, paddingHorizontal: spacing.l, height: 64, width: '100%', maxWidth: 1400, alignSelf: 'center' },
  brand: { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  logo: { width: 28, height: 28 },
  name: { color: colors.text, fontSize: sizes.m, lineHeight: 28, ...typography.display },
  links: { flex: 1, flexDirection: 'row', gap: spacing.s, marginLeft: spacing.l },
  link: { color: colors.textMuted, fontSize: sizes.s, fontWeight: '600', paddingVertical: spacing.s, paddingHorizontal: spacing.m, borderRadius: radius.md },
  linkOn: { color: colors.text, backgroundColor: colors.surface },
  icon: { display: 'flex', alignItems: 'center', justifyContent: 'center', width: 40, height: 40 },
  sign: { display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 20, color: colors.text, fontSize: sizes.s, fontWeight: '700', borderWidth: 1, borderColor: colors.brand, borderRadius: radius.md, paddingVertical: spacing.s, paddingHorizontal: spacing.l },
  moreWrap: { position: 'relative', zIndex: 20 },
  moreButton: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: spacing.s, paddingLeft: spacing.m, paddingRight: spacing.s, borderRadius: radius.md },
  moreText: { color: colors.textMuted, fontSize: sizes.s, fontWeight: '600' },
  moreMenu: {
    position: 'absolute', top: '100%', left: 0, minWidth: 180, marginTop: spacing.xs, padding: spacing.xs, gap: 2,
    backgroundColor: colors.ink, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
  },
  moreHidden: { display: 'none' },
  drop: { padding: spacing.m, gap: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border },
});
