import { useLayout } from '@/api/client';
import { ContainerScreen } from '@/screens/ContainerScreen';

export default function LiveTab() {
  const { data } = useLayout();
  const item = data?.navigation?.items?.find(i => i.itemId === 'nav_live');
  return (
    <ContainerScreen
      containerId={item?.containerId ?? 'container_live'}
      title={item?.label ?? 'Live'}
    />
  );
}
