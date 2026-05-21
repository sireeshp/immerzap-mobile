import { useLayout } from '@/api/client';
import { ContainerScreen } from '@/screens/ContainerScreen';

export default function SocialTab() {
  const { data } = useLayout();
  const item = data?.navigation?.items?.find(i => i.itemId === 'nav_social');
  return (
    <ContainerScreen
      containerId={item?.containerId ?? 'container_social'}
      title={item?.label ?? 'Social'}
    />
  );
}
