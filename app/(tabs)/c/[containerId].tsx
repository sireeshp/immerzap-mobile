/** A tab the server added: any container in the navigation that has no screen of its own. */
import { useLocalSearchParams } from 'expo-router';
import { useLayout } from '@/api/client';
import { ContainerScreen } from '@/screens/ContainerScreen';

export default function ServerTab() {
  const { containerId } = useLocalSearchParams<{ containerId: string }>();
  const { data } = useLayout();
  const item = data?.navigation?.items?.find(i => i.containerId === containerId);
  return <ContainerScreen containerId={containerId} title={item?.label ?? data?.containers?.find(c => c.containerId === containerId)?.title ?? ''} />;
}
