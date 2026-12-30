import { useLayout } from '@/api/client';
import { View } from 'react-native';
import { colors } from '@/theme/tokens';
import { UpgradeBanner } from '@/components/UpgradeBanner';
import { ContainerScreen } from '@/screens/ContainerScreen';
import { HomeFeed } from '@/social/HomeFeed';
import { Chip, Wrap } from '@/components/ui';
import { useState } from 'react';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export default function HomeTab() {
  const { data } = useLayout();
  const [tab, setTab] = useState<'home' | 'feed'>('home');
  const item = data?.navigation?.items?.find(i => i.itemId === 'nav_home');
  return (
    <View style={{ flex: 1, backgroundColor: colors.void }}>
      <UpgradeBanner />
      <View style={{ width: '100%', maxWidth: tab === 'feed' ? 720 : 1400, alignSelf: 'center', paddingHorizontal: spacing.l, paddingTop: spacing.s, alignItems: 'center' }}><Wrap><Chip label={tr('For you')} on={tab === 'home'} onPress={() => setTab('home')} /><Chip label={tr('Feed')} on={tab === 'feed'} onPress={() => setTab('feed')} /></Wrap></View>
      {tab === 'feed' ? <HomeFeed /> : <ContainerScreen
      containerId={item?.containerId ?? 'container_home'}
      title={item?.label ?? 'Home'}
    />}
    </View>
  );
}
