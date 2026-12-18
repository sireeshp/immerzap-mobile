import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useFeatures, useLayout } from '@/api/client';
import { ContainerScreen } from '@/screens/ContainerScreen';
import { colors, radius, spacing, typography } from '@/theme/tokens';

export default function SocialTab() {
  const { data } = useLayout();
  const features = useFeatures();
  const item = data?.navigation?.items?.find(i => i.itemId === 'nav_social');
  return (
    <View style={{ flex: 1 }}>
      <ContainerScreen
        containerId={item?.containerId ?? 'container_social'}
        title={item?.label ?? 'Social'}
      />
      {features.watch_rooms !== false ? (
        <Pressable style={styles.join} accessibilityRole="button" onPress={() => router.push('/watch' as never)}>
          <Text style={styles.joinText}>JOIN WITH CODE</Text>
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
