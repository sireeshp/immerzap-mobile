/** Match extras (Hit or Miss, Predict the XI, Proof of skill...) open in a dialog over the match, so the score stays in view and nothing is reloaded. */
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { usePathname } from 'expo-router';
import { SheetContext } from '@/components/sheetContext';
import { colors, radius, spacing } from '@/theme/tokens';
import HitOrMiss from '../../app/hitormiss/[matchId]';
import PredictXi from '../../app/fantasy/xi/[matchId]';
import ServerScreenView from '../../app/screen/[screenId]';
import Invite from '../../app/invite';
import NewRoom from '../../app/fanroom/new';
import CreateChallenge from '../../app/predict/create';
import Fantasy from '../../app/fantasy/[matchId]';
import Product from '../../app/shop/[id]';
import GoLive from '../../app/live/go';
import Rooms from '../../app/rooms/index';
import Momentum from '../../app/momentum/[matchId]';
import Squad from '../../app/squad/[matchId]';
import Billboards from '../../app/billboards/[matchId]';
import Tactics from '../../app/tactics/[matchId]';
import Coach from '../../app/coach/[matchId]';
import AddStream from './AddStream';
import ShowsSheet from './ShowsSheet';
import MakeMatchGame from './MakeMatchGame';
import MarketSheet from './MarketSheet';
import Leaderboard from '../../app/predict/leaderboard';
import Achievements from '../../app/predict/achievements';
import Community from '../../app/predict/community';
import Bets from '../../app/betting/bets';
import Tiers from '../../app/predict/tiers';
import { tr } from '@/i18n/tr';
import { markSheet, parse, setSheetOpener, showInSheet, type Want } from './sheetOpener';

export { showInSheet };

export function MatchSheetHost() {
  const [want, setWant] = useState<Want | null>(null);
  const path = usePathname();
  useEffect(() => { setSheetOpener(setWant); return () => { setSheetOpener(null); markSheet(false); }; }, []);
  useEffect(() => { markSheet(!!want); }, [want]);
  // Going anywhere else (sign-in, a room) closes the dialog.
  useEffect(() => { setWant(null); }, [path]);
  if (!want) return null;
  const close = () => setWant(null);
  const Body = { hitormiss: HitOrMiss, xi: PredictXi, screen: ServerScreenView, invite: Invite, room: NewRoom, challenge: CreateChallenge, fantasy: Fantasy, product: Product, stream: AddStream, golive: GoLive, rooms: Rooms, momentum: Momentum, squad: Squad, billboards: Billboards, tactics: Tactics, coach: Coach, shows: ShowsSheet, makegame: MakeMatchGame, market: MarketSheet, leaderboard: Leaderboard, achievements: Achievements, community: Community, bets: Bets, tiers: Tiers }[want.kind];
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={styles.wrap}>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={tr('Close')} />
      <View style={styles.sheet}>
        <SheetContext.Provider value={{ params: want.params, close, open: p => { const w = parse(p); if (w) setWant(w); return !!w; } }}>
          <Body />
        </SheetContext.Provider>
      </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // The dialog sits in the middle of the screen, on a dimmed page.
  wrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: spacing.l },
  sheet: { height: '62%', minHeight: 360, maxHeight: 720, maxWidth: 640, width: '100%', backgroundColor: colors.void, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
});
