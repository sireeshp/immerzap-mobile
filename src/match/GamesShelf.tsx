/** The Games tab on a match: everything playable around this match in one place, and the ways to make your own.
 *  Every part is the server's: a section with nothing from the server is not drawn, and the "make" buttons follow the server's feature switches. */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useGate } from '@/api/gate';
import { go, Heading, Muted, requireSignIn } from '@/components/ui';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { showInSheet } from './sheetOpener';
import { MatchGamesList, useMatchGames } from './matchGames';

const open = (path: string) => (showInSheet(path) ? undefined : go(path));

/** The buttons: a pick for this match, a game room, a game of your own. Each follows its feature switch. */
export { MatchGamesList };
export function MakeGame({ matchId }: { matchId: string }) {
  const on = useGate();
  const { signedIn } = useSession();
  const m = encodeURIComponent(matchId);
  const games = useMatchGames(matchId).data;
  const items: { key: string; title: string; text: string; run: () => void }[] = [
    ...(on('betting') ? [{ key: 'pick', title: tr('Make a pick'), text: tr('Ask your friends a question about this match.'), run: () => { if (requireSignIn(signedIn)) open(`/predict/create?matchId=${m}`); } }] : []),
    ...(on('match_games') && games?.canCreate ? [{ key: 'game', title: tr('Make a game for this match'), text: tr('Over or under, trivia, spot it and more. Friends play along.'), run: () => open(`/match-games/new?matchId=${m}`) }] : []),
    ...(on('betting') ? [{ key: 'tiers', title: tr('Levels and drops'), text: tr('Harder questions, shields and badges you earn by playing.'), run: () => open('/predict/tiers') }] : []),
    ...(on('game_shows') ? [{ key: 'room', title: tr('Play a game show'), text: tr('Party games to play together while you watch.'), run: () => open('/shows') }] : []),
    ...(on('game_builder') ? [{ key: 'make', title: tr('Make your own game'), text: tr('Build it by hand, or tell the AI what you want.'), run: () => { if (requireSignIn(signedIn)) open('/shows/create'); } }] : []),
  ];
  if (!items.length && !games?.reason) return null;
  return (
    <View style={{ gap: spacing.s }}>
      <Heading>{tr('Play and make')}</Heading>
      {on('match_games') && games && !games.canCreate && games.reason ? <Muted>{games.reason}</Muted> : null}
      <View style={styles.row}>
        {items.map(i => (
          <Pressable key={i.key} accessibilityRole="button" style={styles.card} onPress={i.run}>
            <Text style={styles.title}>{i.title}</Text>
            <Muted>{i.text}</Muted>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  card: { flexGrow: 1, flexBasis: 200, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: 2 },
  title: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
});
