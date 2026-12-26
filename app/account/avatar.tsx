/** Pick a profile picture from the ones on offer. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Pressable } from 'react-native';
import { api } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { Empty, Loading, Muted, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { colors } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Avatar { id: string; image_url?: string; name?: string }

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
  const data = avatars.data;
  return (
    <>
      {avatars.isLoading ? <Loading /> : null}
      <Problem error={avatars.error ?? choose.error} />
      {data && !data.items.length ? <Empty>{tr('No pictures to choose from yet.')}</Empty> : null}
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
