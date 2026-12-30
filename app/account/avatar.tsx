/** The profile picture: upload your own photo, or pick one from the ones on offer. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { fetch as send } from 'expo/fetch';
import { Platform, Pressable, View } from 'react-native';
import { api } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { Button, Heading, Loading, Muted, PlayerPhoto, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { photoBody } from '@/web/photoBody';
import { useSession } from '@/state/session';
import { colors } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Avatar { id: string; image_url?: string; name?: string }
interface Target { uploadUrl: string; uploadHeaders?: Record<string, string>; publicUrl: string }
const TYPES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** The photo, sent to storage with the link the server gives, then set as the profile picture. */
async function uploadPhoto(asset: ImagePicker.ImagePickerAsset) {
  const mime = (asset.mimeType ?? '').toLowerCase().replace('image/jpg', 'image/jpeg');
  const ext = Object.keys(TYPES).find(k => TYPES[k] === mime) ?? (asset.fileName?.split('.').pop() ?? 'jpg').toLowerCase();
  const type = TYPES[ext] ?? 'image/jpeg';
  const body = await photoBody(asset.uri);
  const target = await api<Target>('/uploads', { body: { kind: 'image', filename: `profile.${TYPES[ext] ? ext : 'jpg'}`, sizeBytes: asset.fileSize ?? body.size } });
  const res = await send(target.uploadUrl, { method: 'PUT', headers: { 'Content-Type': type, ...target.uploadHeaders }, body });
  if (!res.ok) throw new Error('The photo could not be uploaded. Try again with a smaller picture.');
  await api('/me', { method: 'POST', body: { avatarUrl: target.publicUrl } });
}

function Avatars() {
  const client = useQueryClient();
  const avatars = useQuery({ queryKey: ['avatars'], queryFn: () => api<{ items: Avatar[]; selectedId: string | null }>('/me/avatars') });
  const choose = useMutation({
    mutationFn: (avatarId: string) => api('/me/avatar', { method: 'PUT', body: { avatarId } }),
    onSuccess: async () => {
      await refreshAccount().catch(() => undefined);
      await client.invalidateQueries({ predicate: q => ['avatars', 'profile', 'me'].includes(String(q.queryKey[0])) });
    },
  });
  const { user } = useSession();
  const me = useQuery({ queryKey: ['profile', 'me'], queryFn: () => api<{ avatarUrl?: string | null; displayName?: string }>('/me') });
  const photo = useMutation({
    mutationFn: async (camera: boolean) => {
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Allow camera access in your settings, or choose a photo instead.');
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 };
      const shot = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (shot.canceled) return false;
      await uploadPhoto(shot.assets[0]!);
      return true;
    },
    onSuccess: async done => {
      if (!done) return;
      await refreshAccount().catch(() => undefined);
      await client.invalidateQueries({ predicate: q => ['avatars', 'profile', 'me'].includes(String(q.queryKey[0])) });
    },
  });
  const data = avatars.data;
  const name = me.data?.displayName ?? user?.displayName ?? '';
  return (
    <>
      <View style={{ alignItems: 'center', gap: 12 }}>
        <PlayerPhoto url={me.data?.avatarUrl} name={name || 'You'} size={120} />
        {name ? <Muted>{name}</Muted> : null}
      </View>
      <Problem error={photo.error} />
      <Button label={me.data?.avatarUrl ? tr('CHANGE PHOTO') : tr('UPLOAD A PHOTO')} busy={photo.isPending} onPress={() => photo.mutate(false)} />
      {Platform.OS !== 'web' ? <Button secondary label={tr('TAKE A PHOTO')} busy={photo.isPending} onPress={() => photo.mutate(true)} /> : null}
      {photo.data ? <Muted>{tr('Saved.')}</Muted> : null}
      {data?.items.length ? <Heading>{tr('Or choose a picture')}</Heading> : null}
      {avatars.isLoading ? <Loading /> : null}
      <Problem error={avatars.error ?? choose.error} />
      <Wrap>
        {data?.items.map((a, i) => (
          <Pressable
            key={a.id} accessibilityRole="button" accessibilityLabel={a.name || `Picture ${i + 1}`}
            accessibilityState={{ selected: data.selectedId === a.id }} disabled={choose.isPending} onPress={() => choose.mutate(a.id)}
          >
            <Image source={a.image_url} style={{ width: 96, height: 96, borderRadius: 48, borderWidth: 3, borderColor: data.selectedId === a.id ? colors.brand : colors.border }} />
          </Pressable>
        ))}
      </Wrap>
      {choose.isSuccess ? <Muted>{tr('Saved.')}</Muted> : null}
    </>
  );
}

export default function AvatarScreen() {
  return (
    <Screen title={tr('Profile picture')}>
      <SignedIn why={tr('Sign in to choose a picture.')}><Avatars /></SignedIn>
    </Screen>
  );
}
