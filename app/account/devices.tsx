import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Empty, Loading, Problem, Screen, SignedIn, useLeaveIfDisabled } from '@/components/ui';
import { tr } from '@/i18n/tr';

interface DeviceRow { device_id: string; device_name?: string; platform?: string; last_seen_at?: string; current: boolean }

function Devices() {
  const client = useQueryClient();
  const list = useQuery({ queryKey: ['devices'], queryFn: () => api<DeviceRow[]>('/me/devices') });
  const remove = useMutation({
    mutationFn: (path: string) => api(path, { method: 'DELETE' }),
    onSettled: () => client.invalidateQueries({ queryKey: ['devices'] }),
  });
  useLeaveIfDisabled(list.error, remove.error);

  const confirm = (title: string, path: string) =>
    Alert.alert(title, 'It will need to sign in again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => remove.mutate(path) },
    ]);

  if (list.isLoading) return <Loading />;
  return (
    <>
      <Problem error={list.error ?? remove.error} />
      {list.data?.map(d => (
        <Card
          key={d.device_id} icon="devices"
          title={d.device_name || d.platform || 'Unknown device'}
          detail={[d.platform, d.current ? 'This phone' : d.last_seen_at && `Last used ${new Date(d.last_seen_at).toLocaleDateString()}`].filter(Boolean).join(' · ')}
          onPress={d.current ? undefined : () => confirm(`Sign out ${d.device_name || 'this device'}?`, `/me/devices/${encodeURIComponent(d.device_id)}`)}
        />
      ))}
      {(list.data?.length ?? 0) > 1 ? (
        <Button secondary label={tr('SIGN OUT EVERYWHERE ELSE')} busy={remove.isPending} onPress={() => confirm('Sign out all other devices?', '/me/devices')} />
      ) : null}
      {list.data?.length === 1 ? <Empty>{tr('Only this device is signed in.')}</Empty> : null}
    </>
  );
}

export default function DevicesScreen() {
  return (
    <Screen title={tr('Signed-in devices')}>
      <SignedIn why={tr('Sign in to see your devices.')}><Devices /></SignedIn>
    </Screen>
  );
}
