import { useLayout } from '@/api/client';
import { ContainerScreen } from '@/screens/ContainerScreen';

export default function ShopTab() {
  const { data } = useLayout();
  const item = data?.navigation?.items?.find(i => i.itemId === 'nav_shop');
  return (
    <ContainerScreen
      containerId={item?.containerId ?? 'container_shop'}
      title={item?.label ?? 'Shop'}
    />
  );
}
