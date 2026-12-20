/** The buttons the server puts on a card. The first is the main one. */
import { router, type Href } from 'expo-router';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { track } from '@/analytics/tracker';
import { startingBots, flatCatalog, type Catalog, type Room } from '@/shows/api';
import { getSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import type { CardAction, ContentItem } from '@/types/content';
import { watch } from '@/watch/watchApi';
import { openItem } from './openItem';

const signedIn = () => {
  if (getSession().token) return true;
  router.push('/sign-in' as Href);
  return false;
};

async function watchTogether(item: ContentItem) {
  if (!signedIn()) return;
  const code = await watch.create(item.contentId!, item.moduleId!, item.info?.title ?? '', getSession().user?.displayName);
  router.push(`/watch/${code}` as Href);
}

async function invite(item: ContentItem) {
  const title = item.info?.title ?? 'a game';
  // Only a game room has a code a friend can join with.
  if (item.playAt !== '/game-shows/rooms') {
    await Share.share({ message: `Play ${title} with me on Immerzap: https://immerzap.com` });
    return;
  }
  if (!signedIn()) return;
  const game = flatCatalog(await api<Catalog>('/game-shows/catalog')).items.find(g => g.gameId === item.gameId);
  if (!game) return openItem(item);
  const room = await api<Room>('/game-shows/rooms', { body: { gameId: game.gameId, bots: startingBots(game), region: 'global', language: 'en', contentPackIds: [] } });
  router.push(`/shows/room/${room.roomId}` as Href);
  await Share.share({ message: `Join my ${title} game on Immerzap. Room code: ${room.code}` });
}

export function runAction(item: ContentItem, actionId: string): void {
  if (actionId === 'play_along') return openItem(item, { play: true });
  const run = actionId === 'watch_together' ? watchTogether : actionId === 'invite' ? invite : null;
  if (!run) return openItem(item);
  track({ type: 'content_click', contentId: item.contentId, moduleId: item.moduleId, meta: { action: actionId } });
  run(item).catch(e => Alert.alert('Immerzap', (e as Error).message));
}

export function CardActions({ item, mainOnly }: { item: ContentItem; mainOnly?: boolean }) {
  const actions: CardAction[] = item.actions?.slice(0, mainOnly ? 1 : 3) ?? [];
  if (!actions.length) return null;
  return (
    <View style={styles.row}>
      {actions.map((a, i) => (
        <Pressable
          key={a.actionId}
          accessibilityRole="button"
          accessibilityLabel={`${a.label}: ${item.info?.title ?? item.contentId}`}
          hitSlop={4}
          style={[styles.button, i === 0 && styles.main]}
          onPress={() => runAction(item, a.actionId)}
        >
          <Text style={[styles.text, i === 0 && styles.mainText]} numberOfLines={1}>{a.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  button: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.s, paddingVertical: 5 },
  main: { backgroundColor: colors.brand, borderColor: colors.brand },
  text: { color: colors.text, fontSize: sizes.xs },
  mainText: { color: colors.textInverse },
});
