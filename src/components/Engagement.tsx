/** Favourite, like and dislike, saved on the server. Guests are asked to sign in. */
import { MaterialIcons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Pressable, StyleSheet } from 'react-native';
import { api, type Request } from '@/api/http';
import { track } from '@/analytics/tracker';
import { useSession } from '@/state/session';
import { colors, radius } from '@/theme/tokens';
import { requireSignIn } from './ui';

interface State { favorite?: boolean; reaction?: 'like' | 'dislike' | null }

export function Engagement({ contentId, moduleId }: { contentId: string; moduleId?: string }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const path = `/content/${encodeURIComponent(contentId)}`;
  const state = useQuery({ queryKey: ['engagement', contentId], queryFn: () => api<State>(`${path}/engagement`) });
  const change = useMutation({
    mutationFn: ({ to, ...req }: Request & { to: string }) => api<State>(`${path}/${to}`, req),
    onSuccess: data => client.setQueryData(['engagement', contentId], data),
    onError: e => Alert.alert('Not saved', e.message),
  });

  // The server only takes these for videos; other cards answer 404.
  if (!state.data) return null;
  const { favorite, reaction } = state.data;

  const button = (label: string, icon: keyof typeof MaterialIcons.glyphMap, color: string, act: () => void) => (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} style={styles.button} disabled={change.isPending}
      onPress={() => { if (requireSignIn(signedIn)) act(); }}
    >
      <MaterialIcons name={icon} size={22} color={color} />
    </Pressable>
  );
  const react = (kind: 'like' | 'dislike') =>
    change.mutate({ to: 'reaction', body: { reaction: reaction === kind ? null : kind } });

  return (
    <>
      {button('Like', reaction === 'like' ? 'thumb-up' : 'thumb-up-off-alt', reaction === 'like' ? colors.brand : colors.text, () => react('like'))}
      {button('Dislike', reaction === 'dislike' ? 'thumb-down' : 'thumb-down-off-alt', reaction === 'dislike' ? colors.brand : colors.text, () => react('dislike'))}
      {button(favorite ? 'Remove from favorites' : 'Add to favorites', favorite ? 'favorite' : 'favorite-border', favorite ? colors.live : colors.text, () => {
        track({ type: favorite ? 'unfavorite' : 'favorite', contentId, moduleId });
        change.mutate({ to: 'favorite', method: favorite ? 'DELETE' : 'POST' });
      })}
    </>
  );
}

const styles = StyleSheet.create({
  button: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.glassLight },
});
