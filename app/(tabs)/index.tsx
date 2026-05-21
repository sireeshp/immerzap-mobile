import { useLayout } from '@/api/client';
import { ContainerScreen } from '@/screens/ContainerScreen';

export default function HomeTab() {
  const { data } = useLayout();
  const item = data?.navigation?.items?.find(i => i.itemId === 'nav_home');
  return (
    <ContainerScreen
      containerId={item?.containerId ?? 'container_home'}
      title={item?.label ?? 'Home'}
    />
  );
}
