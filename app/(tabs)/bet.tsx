import { useLayout } from '@/api/client';
import { ContainerScreen } from '@/screens/ContainerScreen';

export default function BetTab() {
  const { data } = useLayout();
  const item = data?.navigation?.items?.find(i => i.itemId === 'nav_bet');
  return (
    <ContainerScreen
      containerId={item?.containerId ?? 'container_bet'}
      title={item?.label ?? 'Bet'}
    />
  );
}
