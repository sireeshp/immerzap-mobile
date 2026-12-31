/** "Play together" on a match: rooms, streams, challenges and the four buttons, exactly as the server lists them (GET /sports/matches/{id}/together). A module the server leaves out is not drawn. */
import { useQuery } from '@tanstack/react-query';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { canOpen, pathForScreen } from '@/api/menu';
import { useScreens } from '@/api/screens';
import { go, Heading, Muted, requireSignIn } from '@/components/ui';
import { showInSheet } from './sheetOpener';
import { makeLink, shareLink } from '@/share/api';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';

export interface TogetherAction {
  type: 'Call' | 'OpenScreen' | 'OpenEmbed';
  method?: string; route?: string; body?: Record<string, unknown>; fill?: string[];
  screenId?: string; embed?: { playerUrl?: string; url?: string };
}
export interface TogetherItem {
  contentId: string; contentType: string;
  info?: { title?: string; subtitle?: string; streamedBy?: string; badgeColor?: string; viewers?: number; members?: number };
  action?: TogetherAction;
}
export interface TogetherModule { moduleId: string; moduleType: string; title?: string; items: TogetherItem[] }

export const useTogether = (matchId: string, on = true) =>
  useQuery({ queryKey: ['together', matchId], enabled: on && !!matchId, staleTime: 30_000, queryFn: () => api<{ modules: TogetherModule[] }>(`/sports/matches/${encodeURIComponent(matchId)}/together`) });

/** Match features with a screen of the app's own; the match id follows the path. */
export const MATCH_SCREENS: Record<string, string> = { screen_xi_planner: '/fantasy/xi', screen_hit_or_miss: '/hitormiss', screen_momentum: '/momentum', screen_squad_battle: '/squad', screen_billboards: '/billboards', screen_tactics: '/tactics', screen_coach: '/coach' };

/** Where an item leads. The four match buttons take the app's own forms, which ask for what the server's `fill` lists. */
export async function openTogether(matchId: string, it: TogetherItem, signedIn: boolean): Promise<void> {
  const a = it.action;
  const m = encodeURIComponent(matchId);
  switch (it.contentType) {
    case 'action.invite': return requireSignIn(signedIn) ? open(`/invite?kind=match&target=${m}`) : undefined;
    case 'action.create_room': return requireSignIn(signedIn) ? open(`/fanroom/new?matchId=${m}`) : undefined;
    case 'action.create_challenge': return requireSignIn(signedIn) ? open(`/predict/create?matchId=${m}`) : undefined;
    case 'action.share': { await shareLink(await makeLink('match', matchId)); return; }
    case 'room.fan': return go(`/fanroom/${encodeURIComponent(it.contentId)}`);
    case 'challenge.match': return go('/predict/community');
  }
  if (!a) return;
  if (a.type === 'OpenEmbed') { const u = a.embed?.playerUrl ?? a.embed?.url; if (u) await Linking.openURL(u); return; }
  // A match module (Hit or Miss, Predict the XI) is a generic screen that needs to know which match it is for.
  if (a.type === 'OpenScreen' && a.screenId && MATCH_SCREENS[a.screenId]) return open(`${MATCH_SCREENS[a.screenId]}/${m}`);
  if (a.type === 'OpenScreen') return open(a.screenId ? `${pathForScreen(a.screenId)}${pathForScreen(a.screenId).startsWith('/screen/') ? `?matchId=${m}` : ''}` : (a.route ?? '/'));
  if (a.type === 'Call' && !a.fill?.length && a.route) {
    if (!requireSignIn(signedIn)) return;
    await api(a.route, { method: (a.method ?? 'POST') as 'POST', body: a.body });
  }
}

/** Invite, Create room and Create challenge are in the strip under the match name (and Go live / Create room above it): not drawn a second time here. */
const IN_STRIP = new Set(['action.invite', 'action.create_room', 'action.create_challenge']);

/** In a dialog over the match when it can be, so the score stays in view; otherwise its own page. */
const open = (path: string) => (showInSheet(path) ? undefined : go(path));

const sub = (i: TogetherItem) => i.info?.streamedBy ? `Streamed by ${i.info.streamedBy}` : i.info?.subtitle;

export function Together({ matchId, over, live, cricket, part }: { matchId: string; over?: boolean; live?: boolean; cricket?: boolean; part?: 'actions' | 'more' }) {
  const q = useTogether(matchId);
  const { signedIn } = useSession();
  // Hit or Miss says per match whether it can be played; when it cannot, it is not offered. (It answers only to signed-in people.)
  const hasHom = (q.data?.modules ?? []).some(m => m.items.some(i => i.action?.screenId === 'screen_hit_or_miss'));
  const hom = useQuery({ queryKey: ['hitormiss', matchId, signedIn, 'avail'], enabled: hasHom && signedIn, staleTime: 60_000, retry: false, queryFn: () => api<{ available?: boolean }>(`/hitormiss/matches/${encodeURIComponent(matchId)}`) });
  const homOff = hom.data?.available === false;
  // Predicting the XI is for before the match; once it is under way the teams are known.
  const gone = (i: TogetherItem) => (cricket && /half.?time/i.test(`${i.info?.title ?? ''} ${i.contentId}`)) || (i.action?.screenId === 'screen_hit_or_miss' && homOff) || (i.action?.screenId === 'screen_xi_planner' && (!!live || !!over)) || (i.action?.screenId === 'screen_momentum' && !live) || (i.action?.screenId === 'screen_fantasy' && (!!live || !!over));
  const screens = useScreens().data ?? [];
  // A feature link to a screen the app cannot draw (or one already on this page) is left out, not drawn dead.
  const openable = (i: TogetherItem) => i.contentType !== 'feature.link' || (!!i.action?.screenId && canOpen(i.action.screenId, screens.find(x => x.screenId === i.action!.screenId)));
  const run = (it: TogetherItem) => openTogether(matchId, it, signedIn).catch(() => undefined);
  // A finished match has nothing left to join or host; only the share button stays.
  const modules = (q.data?.modules ?? [])
    .map(m => ({ ...m, items: m.items.filter(i => (!over || i.contentType === 'action.share') && openable(i) && !gone(i) && !IN_STRIP.has(i.contentType)) }))
    .filter(m => m.items.length);
  const isActions = (m: { items: TogetherItem[] }) => m.items.every(i => i.contentType.startsWith('action.'));
  // The buttons sit at the top; the long list of other features goes at the foot of the page, as a sideways row.
  const shown = modules.filter(m => part === 'more' ? !isActions(m) : part === 'actions' ? isActions(m) : true);
  if (!shown.length) return null;
  return (
    <View testID="together" style={{ gap: spacing.s, marginBottom: spacing.m }}>
      {shown.map(m => isActions(m) ? (
        <View key={m.moduleId} style={styles.row}>
          {m.items.map((i, n) => (
            <Pressable key={i.contentId} accessibilityRole="button" accessibilityLabel={i.info?.title} style={[styles.btn, n === 0 && styles.main]} onPress={() => run(i)}>
              <Text style={styles.btnText}>{i.info?.title}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <View key={m.moduleId} style={{ gap: spacing.xs }}>
          <Heading>{m.title ?? m.moduleId.replace(/_/g, ' ')}</Heading>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.s }}>
            {m.items.map(i => (
              <Pressable key={i.contentId} accessibilityRole="button" style={[styles.card, { width: 220 }]} onPress={() => run(i)}>
                <Text style={styles.cardTitle} numberOfLines={1}>{i.info?.title}</Text>
                {sub(i) ? <Muted>{sub(i)}</Muted> : null}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s, justifyContent: 'flex-start' },
  btn: { minHeight: 44, paddingHorizontal: spacing.l, borderRadius: radius.pill, backgroundColor: colors.surfaceHi, alignItems: 'center', justifyContent: 'center' },
  main: { backgroundColor: colors.predict },
  btnText: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: 2 },
  cardTitle: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
});
