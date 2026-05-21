import { Tabs } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { StyleSheet, View } from 'react-native';
import { colors, sizes, spacing, typography } from '@/theme/tokens';

/**
 * Six tabs matching AppLayout.navigation.items.
 *
 * We hard-code the tab structure (rather than driving it from the API)
 * because expo-router's tab definitions are file-system based. The labels,
 * icons, and routing inside each tab still come from the API.
 */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textDim,
        tabBarShowLabel: true,
        tabBarLabelStyle: {
          ...typography.eyebrow,
          fontSize: 10,
          marginTop: -2,
        },
        tabBarStyle: styles.bar,
        tabBarBackground: () => (
          <View style={StyleSheet.absoluteFill}>
            <BlurView
              tint="dark"
              intensity={70}
              style={StyleSheet.absoluteFill}
            />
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
      <Tabs.Screen
        name="index"
        options={{
          title: 'HOME',
          tabBarIcon: ({ color }) => (
            <MaterialIcons name="home" size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="live"
        options={{
          title: 'LIVE',
          tabBarIcon: ({ color }) => (
            <MaterialIcons name="live-tv" size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="social"
        options={{
          title: 'SOCIAL',
          tabBarIcon: ({ color }) => (
            <MaterialIcons name="group" size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="bet"
        options={{
          title: 'BET',
          tabBarIcon: ({ color }) => (
            <MaterialIcons name="casino" size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="play"
        options={{
          title: 'PLAY',
          tabBarIcon: ({ color }) => (
            <MaterialIcons name="sports-esports" size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="shop"
        options={{
          title: 'SHOP',
          tabBarIcon: ({ color }) => (
            <MaterialIcons name="shopping-cart" size={22} color={color} />
          ),
        }}
      />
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
