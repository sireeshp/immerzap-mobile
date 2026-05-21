import { useLayout } from '@/api/client';
import { ContainerScreen } from '@/screens/ContainerScreen';

export default function PlayTab() {
  const { data } = useLayout();
  const item = data?.navigation?.items?.find(i => i.itemId === 'nav_play');
  return (
    <ContainerScreen
      containerId={item?.containerId ?? 'container_play'}
      title={item?.label ?? 'Play'}
    />
  );
}
