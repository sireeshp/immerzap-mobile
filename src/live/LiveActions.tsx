/** "Go live" and "Create room" beside a page's own streams and rooms. */
import { View } from 'react-native';
import { Button, go } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { spacing } from '@/theme/tokens';

export function LiveActions({ sport, game, matchId }: { sport?: string; game?: string; matchId?: string }) {
  const q = [sport && `sport=${encodeURIComponent(sport)}`, game && `game=${encodeURIComponent(game)}`, matchId && `matchId=${encodeURIComponent(matchId)}`].filter(Boolean).join('&');
  return (
    <View style={{ flexDirection: 'row', gap: spacing.s, flexWrap: 'wrap' }}>
      <Button label={tr('GO LIVE')} onPress={() => go(`/live/go${q ? `?${q}` : ''}`)} />
      <Button secondary label={tr('CREATE ROOM')} onPress={() => go(`/rooms?create=1${q ? `&${q}` : ''}`)} />
    </View>
  );
}
