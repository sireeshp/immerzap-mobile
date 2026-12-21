import { Tabs } from 'expo-router';
import { BlurView } from 'expo-blur';
import { MaterialIcons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { useLayout } from '@/api/client';
import { isWeb } from '@/web/nav';
import { iconFor } from '@/theme/icons';
import { colors, spacing, typography } from '@/theme/tokens';

// File-slug → server NavItem.itemId. Keep file routes stable; let server
// drive labels, icons, badges, container IDs.
const SLUG_TO_ITEM_ID: Record<string, string> = {
  index: 'nav_home',
  live: 'nav_live',
  social: 'nav_social',
  bet: 'nav_bet',
  play: 'nav_play',
  shop: 'nav_shop',
};

// Fallback when the server hasn't responded yet
const FALLBACK: Record<string, { title: string; icon: string }> = {
  index: { title: 'HOME', icon: 'home' },
  live: { title: 'LIVE', icon: 'live-tv' },
  social: { title: 'SOCIAL', icon: 'group' },
  bet: { title: 'BET', icon: 'casino' },
  play: { title: 'PLAY', icon: 'sports-esports' },
  shop: { title: 'SHOP', icon: 'shopping-cart' },
};

export default function TabsLayout() {
  const { data: layout } = useLayout();
  const items = layout?.navigation?.items ?? [];
  const byId = new Map(items.map(i => [i.itemId, i]));

  function optionsForSlug(slug: string) {
    const itemId = SLUG_TO_ITEM_ID[slug];
    const item = byId.get(itemId);
    const fb = FALLBACK[slug];
    const icon = (item?.iconName ? iconFor(item.iconName) : (fb.icon as any));
    const title = (item?.label ?? fb.title).toUpperCase();
    // Hide tab entirely when server omits it
    const href = layout && !item ? null : undefined;

    return {
      title,
      href,
      tabBarBadge: item?.badgeCount ?? undefined,
      tabBarIcon: ({ color }: { color: unknown }) => (
        <MaterialIcons name={icon} size={22} color={color as string} />
      ),
    };
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: layout?.branding?.branding?.primaryColorHex ?? colors.text,
        tabBarInactiveTintColor: colors.textDim,
        tabBarShowLabel: true,
        tabBarLabelStyle: {
          ...typography.eyebrow,
          fontSize: 10,
          marginTop: -2,
        },
        // The website has its menu at the top.
        tabBarStyle: isWeb ? { display: 'none' } : styles.bar,
        tabBarBackground: () => (
          <View style={StyleSheet.absoluteFill}>
            <BlurView tint="dark" intensity={70} style={StyleSheet.absoluteFill} />
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: 'rgba(6,7,12,0.55)' },
              ]}
            />
          </View>
        ),
      }}
    >
      <Tabs.Screen name="index" options={optionsForSlug('index')} />
      <Tabs.Screen name="live" options={optionsForSlug('live')} />
      <Tabs.Screen name="social" options={optionsForSlug('social')} />
      <Tabs.Screen name="bet" options={optionsForSlug('bet')} />
      <Tabs.Screen name="play" options={optionsForSlug('play')} />
      <Tabs.Screen name="shop" options={optionsForSlug('shop')} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: 'transparent',
    elevation: 0,
    paddingTop: spacing.s,
    height: 78,
  },
});
