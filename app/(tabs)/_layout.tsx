import { Tabs, router, usePathname, type Href } from 'expo-router';
import { BlurView } from 'expo-blur';
import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { MoreSheet } from '@/components/MoreSheet';
import { useExperience } from '@/play/betMode';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLayout } from '@/api/client';
import { appRoute, useNavigation } from '@/api/navigation';
import { activePath, BEFORE_LAYOUT, splitTabs, tabsOf } from '@/api/nav';
import { isWeb } from '@/web/nav';
import { iconFor } from '@/theme/icons';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

function ServerTabBar() {
  const { data: layout } = useLayout();
  const exp = useExperience();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  // The Bet tab is called Predict for people who play for points; the server says which.
  const named = (layout?.navigation?.items?.length ? layout.navigation.items : BEFORE_LAYOUT)
    .map(i => (i.itemId === 'nav_bet' && !exp.legacy ? { ...i, label: exp.labels.tab } : i));
  const nav = useNavigation()?.tabs;
  // The server's own split (main tabs, and what goes behind More) when it sends one.
  const fromServer = (t: { id: string; label: string; icon?: string; route: string; badge?: string | number | null; section?: string }) =>
    ({ section: t.section, item: { itemId: t.id, label: t.label, iconName: t.icon, badgeCount: typeof t.badge === 'number' ? t.badge : t.badge ? Number(t.badge) || undefined : undefined } as (typeof named)[number], path: appRoute(t.route) });
  const tabs = nav?.all?.length ? nav.all.filter(t => !!t.route).map(fromServer) : tabsOf(named);
  const here = activePath(tabs, pathname);
  const split = nav?.main?.length
    ? { main: nav.main.map(fromServer), more: (nav.more?.items ?? []).filter(i => i.route).map(i => fromServer({ id: i.id, label: i.label, icon: i.icon, route: i.route!, badge: i.badge })) }
    : splitTabs(tabs, nav?.phoneMax ?? 4);
  const { main, more } = split;
  const [sheet, setSheet] = useState(false);
  const moreOn = more.some(t => t.path === here);
  const tint = layout?.branding?.branding?.primaryColorHex ?? colors.text;
  // The website has its menu at the top.
  if (isWeb || !tabs.length) return null;

  return (
    <View style={[styles.bar, { height: 62 + insets.bottom, paddingBottom: insets.bottom }]}>
      <View style={StyleSheet.absoluteFill}>
        <BlurView tint="dark" intensity={70} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6,7,12,0.55)' }]} />
      </View>
      {main.map(({ item, path }) => {
        const on = path === here;
        const color = on ? tint : colors.textDim;
        const label = (item.label ?? '').toUpperCase();
        return (
          <Pressable
            key={item.itemId ?? path} style={styles.tab} accessibilityRole="tab"
            accessibilityState={{ selected: on }} accessibilityLabel={label}
            onPress={() => { if (!on) router.navigate(path as Href); }}
          >
            <View>
              <MaterialIcons name={iconFor(item.iconName)} size={22} color={color} />
              {item.badgeCount ? <View style={styles.badge}><Text style={styles.badgeText} numberOfLines={1}>{String(item.badgeCount)}</Text></View> : null}
            </View>
            <Text style={[styles.label, { color }]} numberOfLines={1}>{label}</Text>
          </Pressable>
        );
      })}
      {more.length ? (
        <Pressable
          style={styles.tab} accessibilityRole="tab" accessibilityLabel={tr('EXPLORE')}
          accessibilityState={{ selected: moreOn, expanded: sheet }} onPress={() => setSheet(true)}
        >
          <MaterialIcons name="more-horiz" size={22} color={moreOn ? tint : colors.textDim} />
          <Text style={[styles.label, { color: moreOn ? tint : colors.textDim }]}>{tr('EXPLORE')}</Text>
        </Pressable>
      ) : null}
      <MoreSheet
        open={sheet} entries={more} here={here} onClose={() => setSheet(false)}
        onPick={path => { setSheet(false); router.navigate(path as Href); }}
      />
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={() => <ServerTabBar />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="live" />
      <Tabs.Screen name="social" />
      <Tabs.Screen name="bet" />
      <Tabs.Screen name="play" />
      <Tabs.Screen name="shop" />
      <Tabs.Screen name="c/[containerId]" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row',
    borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.s,
  },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  label: { ...typography.eyebrow, fontSize: 10 },
  badge: {
    position: 'absolute', top: -4, left: 12, minWidth: 16, paddingHorizontal: 4, height: 16,
    borderRadius: radius.pill, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center',
  },
  badgeText: { color: colors.textInverse, fontSize: sizes.xs - 2 },
});
