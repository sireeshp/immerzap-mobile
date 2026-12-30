import { useLayout } from '@/api/client';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { HomeLeft, HomeRight } from '@/social/HomeSide';
import { useRoomy } from '@/theme/roomy';
import { colors, radius, sizes } from '@/theme/tokens';
import { UpgradeBanner } from '@/components/UpgradeBanner';
import { ContainerScreen } from '@/screens/ContainerScreen';
import { HomeFeed } from '@/social/HomeFeed';
import { useState } from 'react';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export default function HomeTab() {
  const { data } = useLayout();
  const [tab, setTab] = useState<'home' | 'feed'>('home');
  const { width } = useRoomy();
  const desk = width >= 1100;
  const item = data?.navigation?.items?.find(i => i.itemId === 'nav_home');
  const center = tab === 'feed' ? <HomeFeed /> : <ContainerScreen containerId={item?.containerId ?? 'container_home'} title={item?.label ?? 'Home'} />;
  const switcher = (
    <View style={styles.switch} accessibilityRole="tablist">
      {([['home', 'For you'], ['feed', 'Feed']] as const).map(([k, l]) => (
        <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)} style={[styles.seg, tab === k && styles.segOn]}>
          <Text style={[styles.segText, tab === k && styles.segTextOn]}>{tr(l)}</Text>
        </Pressable>
      ))}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.void }}>
      <UpgradeBanner />
      <View style={{ flex: 1, flexDirection: 'row', width: '100%', maxWidth: desk ? 1500 : 760, alignSelf: 'center', gap: spacing.l, paddingHorizontal: desk ? spacing.l : 0 }}>
        {desk ? <View style={{ width: 260, paddingTop: spacing.l }}><HomeLeft /></View> : null}
        <View style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: desk ? 0 : spacing.l, paddingTop: spacing.s }}>{switcher}</View>
          {center}
        </View>
        {desk ? <View style={{ width: 300, paddingTop: spacing.l }}><HomeRight /></View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  switch: { flexDirection: 'row', borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink, padding: 4 },
  seg: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: radius.pill },
  segOn: { backgroundColor: colors.brand },
  segText: { color: colors.textMuted, fontSize: sizes.l, fontWeight: '700' },
  segTextOn: { color: colors.textInverse },
});
