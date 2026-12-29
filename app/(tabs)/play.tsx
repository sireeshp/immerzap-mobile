import { useLayout } from '@/api/client';
import { View } from 'react-native';
import { LeagueJoinCard } from '@/league/League';
import { ContainerScreen } from '@/screens/ContainerScreen';

export default function PlayTab() {
  const { data } = useLayout();
  const item = data?.navigation?.items?.find(i => i.itemId === 'nav_play');
  return (
    <View style={{ flex: 1 }}>
      <LeagueJoinCard />
      <ContainerScreen
      containerId={item?.containerId ?? 'container_play'}
      title={item?.label ?? 'Play'}
    />
    </View>
  );
}
