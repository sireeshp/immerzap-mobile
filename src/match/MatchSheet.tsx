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
import { tr } from '@/i18n/tr';

type Want = { kind: 'hitormiss' | 'xi' | 'screen' | 'invite' | 'room' | 'challenge' | 'fantasy' | 'product' | 'stream' | 'golive' | 'rooms' | 'momentum' | 'squad' | 'billboards' | 'tactics' | 'coach'; params: Record<string, string> };
let opener: ((w: Want | null) => void) | null = null;

/** Which dialog a path belongs to, or null when it has to be a page. */
function parse(path: string): Want | null {
  let m = path.match(/^\/hitormiss\/([^/?]+)/);
  if (m) return { kind: 'hitormiss', params: { matchId: m[1]! } };
  m = path.match(/^\/(billboards|tactics|coach)\/([^/?]+)/);
  if (m) return { kind: m[1] as 'billboards' | 'tactics' | 'coach', params: { matchId: m[2]! } };
  m = path.match(/^\/squad\/([^/?]+)/);
  if (m) return { kind: 'squad', params: { matchId: m[1]! } };
  m = path.match(/^\/momentum\/([^/?]+)/);
  if (m) return { kind: 'momentum', params: { matchId: m[1]! } };
  m = path.match(/^\/fantasy\/xi\/([^/?]+)/);
  if (m) return { kind: 'xi', params: { matchId: m[1]! } };
  m = path.match(/^\/fantasy\/([^/?]+)(?:\?contest=([^&]+))?$/);
  if (m) return { kind: 'fantasy', params: { matchId: m[1]!, ...(m[2] ? { contest: m[2] } : {}) } };
  m = path.match(/^\/sheet\/stream\/([^/?]+)/);
  if (m) return { kind: 'stream', params: { matchId: m[1]! } };
  m = path.match(/^\/shop\/(?!cart|wishlist|orders|auctions|moments|coupons|design|checkout|products)([^/?]+)$/);
  if (m) return { kind: 'product', params: { id: m[1]! } };
  m = path.match(/^\/screen\/([^/?]+)(?:\?matchId=([^&]+))?/);
  if (m) return { kind: 'screen', params: { screenId: m[1]!, ...(m[2] ? { matchId: m[2] } : {}) } };
  m = path.match(/^\/invite\?kind=match&target=([^&]+)/);
  if (m) return { kind: 'invite', params: { kind: 'match', target: m[1]! } };
  m = path.match(/^\/fanroom\/new\?matchId=([^&]+)/);
  if (m) return { kind: 'room', params: { matchId: m[1]! } };
  m = path.match(/^\/predict\/create\?matchId=([^&]+)/);
  if (m) return { kind: 'challenge', params: { matchId: m[1]! } };
  m = path.match(/^\/(live\/go|rooms)\?(.*)$/);
  if (m) return { kind: m[1] === 'rooms' ? 'rooms' : 'golive', params: Object.fromEntries(new URLSearchParams(m[2])) };
  return null;
}

/** Opens the dialog when a match page is showing; false means nothing can show it and the caller should navigate. */
export function showInSheet(path: string): boolean {
  const w = opener && parse(path);
  if (!w) return false;
  opener!(w);
  return true;
}

export function MatchSheetHost() {
  const [want, setWant] = useState<Want | null>(null);
  const path = usePathname();
  useEffect(() => { opener = setWant; return () => { opener = null; }; }, []);
  // Going anywhere else (sign-in, a room) closes the dialog.
  useEffect(() => { setWant(null); }, [path]);
  if (!want) return null;
  const close = () => setWant(null);
  const Body = { hitormiss: HitOrMiss, xi: PredictXi, screen: ServerScreenView, invite: Invite, room: NewRoom, challenge: CreateChallenge, fantasy: Fantasy, product: Product, stream: AddStream, golive: GoLive, rooms: Rooms, momentum: Momentum, squad: Squad, billboards: Billboards, tactics: Tactics, coach: Coach }[want.kind];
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
