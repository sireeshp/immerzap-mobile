import { useLayout } from '@/api/client';
import { useExperience } from '@/play/betMode';
import { ContainerScreen } from '@/screens/ContainerScreen';

export default function PredictTab() {
  const { data } = useLayout();
  const exp = useExperience();
  const item = data?.navigation?.items?.find(i => i.itemId === 'nav_bet');
  return (
    <ContainerScreen
      containerId={item?.containerId ?? 'container_predict'}
      title={exp.legacy ? item?.label ?? exp.labels.title : exp.labels.title}
    />
  );
}
