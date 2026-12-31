/** "Go live" and "Create room" beside a page's own streams and rooms. */
import { showInSheet } from '@/match/sheetOpener';
import { View } from 'react-native';
import { Button, go } from '@/components/ui';
import { useLockedAction } from '@/components/UpgradeCard';
import { tr } from '@/i18n/tr';
import { spacing } from '@/theme/tokens';

export function LiveActions({ sport, game, matchId }: { sport?: string; game?: string; matchId?: string }) {
  const q = [sport && `sport=${encodeURIComponent(sport)}`, game && `game=${encodeURIComponent(game)}`, matchId && `matchId=${encodeURIComponent(matchId)}`].filter(Boolean).join('&');
  const live = useLockedAction('go_live');
  const room = useLockedAction('create_room');
  return (
    <View style={{ flexDirection: 'row', gap: spacing.s, flexWrap: 'wrap' }}>
      <Button label={live.locked ? `🔒 ${tr('GO LIVE')}` : tr('GO LIVE')} onPress={live.guard(() => { const to = `/live/go${q ? `?${q}` : ''}`; if (!showInSheet(to)) go(to); })} />{live.node}
      <Button secondary label={room.locked ? `🔒 ${tr('CREATE ROOM')}` : tr('CREATE ROOM')} onPress={room.guard(() => { const to = `/rooms?create=1${q ? `&${q}` : ''}`; if (!showInSheet(to)) go(to); })} />{room.node}
    </View>
  );
}
