import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useLayout } from '@/api/client';
import { useGate } from '@/api/gate';
import { ContainerScreen } from '@/screens/ContainerScreen';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export default function SocialTab() {
  const { data } = useLayout();
  const gate = useGate();
  const item = data?.navigation?.items?.find(i => i.itemId === 'nav_social');
  return (
    <View style={{ flex: 1 }}>
      <ContainerScreen
        containerId={item?.containerId ?? 'container_social'}
        title={item?.label ?? 'Social'}
      />
      {gate('watch_rooms') ? (
        <Pressable style={styles.join} accessibilityRole="button" onPress={() => router.push('/watch' as never)}>
          <Text style={styles.joinText}>{tr('JOIN WITH CODE')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Above the tab bar, which floats over the screen.
  join: {
    position: 'absolute', right: spacing.l, bottom: 94, backgroundColor: colors.brand,
    borderRadius: radius.pill, paddingHorizontal: spacing.l, paddingVertical: spacing.m,
  },
  joinText: { color: colors.textInverse, ...typography.eyebrow },
});
