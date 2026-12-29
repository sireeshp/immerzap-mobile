import { useLayout } from '@/api/client';
import { View } from 'react-native';
import { colors } from '@/theme/tokens';
import { UpgradeBanner } from '@/components/UpgradeBanner';
import { ContainerScreen } from '@/screens/ContainerScreen';

export default function HomeTab() {
  const { data } = useLayout();
  const item = data?.navigation?.items?.find(i => i.itemId === 'nav_home');
  return (
    <View style={{ flex: 1, backgroundColor: colors.void }}>
      <UpgradeBanner />
      <ContainerScreen
      containerId={item?.containerId ?? 'container_home'}
      title={item?.label ?? 'Home'}
    />
    </View>
  );
}
