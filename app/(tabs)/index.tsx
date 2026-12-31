import { useLayout } from '@/api/client';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { HeaderActions } from '@/components/HeaderActions';
import { HomeLeft, HomeRight } from '@/social/HomeSide';
import { useRoomy } from '@/theme/roomy';
import { colors, radius, sizes, typography } from '@/theme/tokens';
import { UpgradeBanner } from '@/components/UpgradeBanner';
import { ContainerScreen } from '@/screens/ContainerScreen';
import { HomeFeed } from '@/social/HomeFeed';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export default function HomeTab() {
  const { data } = useLayout();
  const [tab, setTab] = useState<'home' | 'feed'>('home');
  const { width } = useRoomy();
  const desk = width >= 1100;
  const item = data?.navigation?.items?.find(i => i.itemId === 'nav_home');
  const center = tab === 'feed' ? <HomeFeed /> : <ContainerScreen bare containerId={item?.containerId ?? 'container_home'} title={item?.label ?? 'Home'} />;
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
    // The top edge is kept clear of the notch and status bar, banner included.
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.void }}>
      <View style={{ flex: 1, flexDirection: 'row', width: '100%', maxWidth: desk ? 1500 : 760, alignSelf: 'center', gap: spacing.l, paddingHorizontal: desk ? spacing.l : 0 }}>
        {desk ? <View style={{ width: 260, paddingTop: spacing.l }}><HomeLeft /></View> : null}
        <View style={{ flex: 1 }}>
          {/* One header for both tabs: the title, then the plan banner, then For you / Feed. */}
          <View style={{ paddingHorizontal: desk ? 0 : spacing.l, paddingTop: spacing.s, paddingBottom: spacing.s, flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1, gap: 2 }}>
              {Platform.OS === 'web' ? null : <Text style={styles.eyebrow}>{tr('IMMERZAP')}</Text>}
              <Text style={styles.title}>{item?.label ?? tr('Home')}</Text>
            </View>
            {Platform.OS === 'web' ? null : <HeaderActions />}
          </View>
          <UpgradeBanner />
          <View style={{ paddingHorizontal: desk ? 0 : spacing.l, paddingTop: spacing.m }}>{switcher}</View>
          {center}
        </View>
        {desk ? <View style={{ width: 300, paddingTop: spacing.l }}><HomeRight /></View> : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  eyebrow: { color: colors.brand, fontSize: sizes.xs, ...typography.eyebrow },
  title: { color: colors.text, fontSize: sizes.display, ...typography.display },
  switch: { flexDirection: 'row', borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink, padding: 4 },
  seg: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: radius.pill },
  segOn: { backgroundColor: colors.brand },
  segText: { color: colors.textMuted, fontSize: sizes.l, fontWeight: '700' },
  segTextOn: { color: colors.textInverse },
});
