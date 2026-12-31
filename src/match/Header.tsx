/** The match page's own pieces from the design: the status bar, the delayed banner, "Open in this match", the shop card, the chat button and "Next up". */
import { MaterialIcons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { apiBase } from '@/api/config';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { openAssistant } from '@/ai/Assistant';
import { api } from '@/api/http';
import { go, requireSignIn } from '@/components/ui';
import { productId, useProducts } from '@/shop/api';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { isOver, type MatchExperience } from './api';
import { showInSheet } from './sheetOpener';
import { kickoff, lateBy } from './time';
import { tr } from '@/i18n/tr';

const enc = encodeURIComponent;
const sheetOrGo = (path: string) => { if (!showInSheet(path)) go(path); };

/** The state of the match as one coloured badge, the way the design shows it. */
function badgeOf(d: MatchExperience): { text: string; color: string; extra?: string } {
  const m = d.match;
  const overs = d.scoreboard?.oversDisplay ? `${d.scoreboard.oversDisplay} ov` : undefined;
  if (isOver(m.status)) return { text: tr('FULL TIME'), color: colors.win, extra: tr('Ended') };
  if (m.lifecycle === 'delayed' || (m.overdueSec ?? 0) > 0) return { text: tr('DELAYED'), color: colors.warning, extra: overs ?? lateBy(m.overdueSec) };
  if (m.status === 'live') return { text: tr('LIVE'), color: colors.live, extra: overs };
  return { text: tr('UPCOMING'), color: colors.brand, extra: m.startTime ? new Date(m.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : undefined };
}

/** Status badge, reminder bell and share, then where and when it is played. */
export function MatchToolbar({ data, phase, children }: { data: MatchExperience; phase?: string; children?: React.ReactNode }) {
  const { signedIn } = useSession();
  const id = data.matchId;
  const b = badgeOf(data);
  const [reminded, setReminded] = useState(false);
  const bell = useMutation({
    mutationFn: () => api<{ reminded: boolean }>(`/sports/matches/${enc(id)}/reminder`, reminded ? { method: 'DELETE' } : { body: {} }),
    onSuccess: r => setReminded(r.reminded),
  });
  const upcoming = !isOver(data.match.status) && data.match.status !== 'live';
  const share = () => {
    const url = Platform.OS === 'web' && typeof window !== 'undefined' ? `${window.location.origin}/match/${enc(id)}` : `https://app.immerzap.com/match/${enc(id)}`;
    Share.share({ message: `${data.match.title} on Immerzap`, url }).catch(() => undefined);
  };
  const c = data.match.conditions;
  const line = [data.match.competition, data.match.venue?.name, kickoff(data.match.startTime), c?.weather && `${c.temperatureC != null ? `${c.temperatureC}°C, ` : ''}${c.weather.toLowerCase()}`, c?.pitch].filter(Boolean).join(' · ');
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.badge, { backgroundColor: b.color }]}><Text style={styles.badgeText}>{b.text}</Text></View>
        {phase || b.extra ? <Text style={styles.extra} numberOfLines={1}>{phase ?? b.extra}</Text> : null}
        <View style={{ flex: 1 }} />
        {upcoming && id.startsWith('sp_') ? (
          <Pressable accessibilityRole="button" accessibilityLabel={reminded ? tr('Remove reminder') : tr('Remind me')} style={styles.icon} onPress={() => requireSignIn(signedIn) && bell.mutate()}>
            <MaterialIcons name={reminded ? 'notifications-active' : 'notifications-none'} size={20} color={reminded ? colors.brand : colors.text} />
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Share')} style={styles.icon} onPress={share}>
          <MaterialIcons name="share" size={20} color={colors.text} />
        </Pressable>
      </View>
      {line ? <Text style={styles.line}>{line}</Text> : null}
      {children}
    </View>
  );
}

/** Play stopped: say so above the score, and that picks wait. The server's own words win when it sends them. */
export function DelayBanner({ data }: { data: MatchExperience }) {
  const delayed = data.match.lifecycle === 'delayed' || (data.match.overdueSec ?? 0) > 0 || !!data.feed?.predictionsPaused;
  if (!delayed || isOver(data.match.status)) return null;
  const said = data.feed?.message ?? undefined;
  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Text style={styles.bannerText}>{said ?? tr('Play is delayed. Picks are paused until play starts again.')}</Text>
    </View>
  );
}

/** What can be picked on this match and whether it is open: one line per question. */
export function OpenSummary({ data }: { data: MatchExperience }) {
  const rows = data.markets.filter(m => m.selections.length >= 2).slice(0, 4);
  if (!rows.length || isOver(data.match.status)) return null;
  const paused = !!data.feed?.predictionsPaused || !!data.freshness?.stale;
  return (
    <View style={styles.panel}>
      <View style={styles.head}>
        <View style={[styles.dot, { backgroundColor: `${colors.win}22` }]}><MaterialIcons name="schedule" size={18} color={colors.win} /></View>
        <Text style={styles.title}>{tr('Open in this match')}</Text>
      </View>
      {rows.map(m => {
        const locked = m.suspended || paused;
        const when = m.lockOptions.find(o => o.available)?.text;
        return (
          <Pressable key={m.marketKey} accessibilityRole="button" accessibilityLabel={m.name} style={styles.item} onPress={() => { showInSheet(`/market/${encodeURIComponent(data.matchId)}/${encodeURIComponent(m.marketKey)}`); }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemName} numberOfLines={1}>{m.name}</Text>
              <Text style={styles.itemSub} numberOfLines={1}>{locked ? tr('Locked for now') : when ?? tr('Open now')}</Text>
            </View>
            <View style={[styles.chip, { borderColor: locked ? colors.warning : colors.win }]}>
              <Text style={[styles.chipText, { color: locked ? colors.warning : colors.win }]}>{locked ? tr('Locked') : tr('Open')}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The shop beside the match: what is on sale, each with its own button. */
export function MatchShop() {
  const products = useProducts();
  const items = (products.data?.items ?? []).slice(0, 8);
  if (!items.length) return null;
  return (
    <View style={styles.panel}>
      <View style={styles.head}>
        <View style={[styles.dot, { backgroundColor: `${colors.fantasy}22` }]}><MaterialIcons name="shopping-bag" size={18} color={colors.fantasy} /></View>
        <Text style={styles.title}>{tr('Match shop')}</Text>
      </View>
      {items.map(p => {
        const path = `/shop/${enc(productId(p))}`;
        return (
          <Pressable key={p.contentId} accessibilityRole="button" style={styles.item} onPress={() => sheetOrGo(path)}>
            {p.info.thumbnailUrl ? <Image source={p.info.thumbnailUrl} style={styles.thumb} contentFit="cover" /> : null}
            <View style={{ flex: 1 }}>
              <Text style={styles.itemName} numberOfLines={1}>{p.info.title}</Text>
              {p.info.commerce.priceLabel ? <Text style={styles.itemSub} numberOfLines={1}>{p.info.commerce.priceLabel}</Text> : null}
            </View>
            <View style={styles.btn}><Text style={styles.btnText}>{tr('Buy')}</Text></View>
          </Pressable>
        );
      })}
    </View>
  );
}

interface PerkCard {
  contentId: string;
  info: { title: string; subtitle?: string; imageUrl?: string | null; thumbnailUrl?: string | null; costPoints?: number; unlocked?: boolean; available?: boolean; reason?: string | null; affiliateDisclosure?: string };
  action?: { route?: string; label?: string };
}
interface PerkShelf { title?: string; subtitle?: string; compliance?: { disclosure?: string }; items?: PerkCard[] }
interface Got { code?: string; link?: string }

/** Partner perks that fit this match, from the Play block. Points have no cash value; links are free, codes cost Points. Nothing is drawn when the server sends none. */
export function MatchPerks({ matchId }: { matchId: string }) {
  const client = useQueryClient();
  const [got, setGot] = useState<Record<string, Got>>({});
  const q = useQuery({ queryKey: ['feature', 'play', matchId], retry: false, staleTime: 15_000, queryFn: () => api<{ perks?: PerkShelf | null }>(`/sports/matches/${enc(matchId)}/play`) });
  const unlock = useMutation({
    mutationFn: (c: PerkCard) => api<Got>(c.action?.route ?? `/partner-perks/${enc(c.contentId)}/unlock`, { body: { idempotencyKey: `${c.contentId}-${Date.now()}` } }),
    onSuccess: (r, c) => {
      setGot(g => ({ ...g, [c.contentId]: r }));
      client.invalidateQueries({ queryKey: ['partner-perks'] });
      client.invalidateQueries({ queryKey: ['points'] });
      if (r.link) WebBrowser.openBrowserAsync(r.link.startsWith('/') ? `${apiBase()}${r.link}` : r.link).catch(() => undefined);
    },
  });
  const shelf = q.data?.perks;
  const items = (shelf?.items ?? []).slice(0, 6);
  if (!items.length) return null;
  return (
    <View style={styles.panel}>
      <View style={styles.head}>
        <View style={[styles.dot, { backgroundColor: `${colors.predict}22` }]}><MaterialIcons name="redeem" size={18} color={colors.predict} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{shelf?.title ?? tr('Partner perks')}</Text>
          {shelf?.subtitle ? <Text style={styles.itemSub}>{shelf.subtitle}</Text> : null}
        </View>
      </View>
      {items.map(c => {
        const i = c.info;
        const cost = i.costPoints ?? 0;
        const held = got[c.contentId];
        const label = i.unlocked || held ? tr('Open') : cost > 0 ? `${cost.toLocaleString()} ${tr('pts')}` : tr('Shop');
        return (
          <View key={c.contentId}>
            <Pressable accessibilityRole="button" style={styles.item} disabled={i.available === false || unlock.isPending} onPress={() => unlock.mutate(c)}>
              {i.thumbnailUrl || i.imageUrl ? <Image source={i.thumbnailUrl ?? i.imageUrl!} style={styles.thumb} contentFit="cover" /> : null}
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName} numberOfLines={1}>{i.subtitle ?? i.title}</Text>
                <Text style={styles.itemSub} numberOfLines={1}>{i.available === false ? (i.reason ?? tr('Not available')) : i.title}</Text>
              </View>
              <View style={[styles.btn, i.available === false && { opacity: 0.5 }]}><Text style={styles.btnText}>{label}</Text></View>
            </Pressable>
            {held?.code ? (
              <Pressable accessibilityRole="button" style={[styles.btn, { alignSelf: 'flex-start', marginTop: spacing.xs }]} onPress={() => Clipboard.setStringAsync(held.code!)}>
                <Text style={styles.btnText}>{`${tr('COPY CODE')} ${held.code}`}</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
      {unlock.error ? <Text style={styles.itemSub}>{tr('Sign in to unlock a perk, or try again.')}</Text> : null}
      <Text style={styles.itemSub}>{shelf?.compliance?.disclosure ?? tr('Points unlock a partner promotion. You pay the merchant. No cash value.')}</Text>
      <Text style={styles.itemSub}>{items.find(c => c.info.affiliateDisclosure)?.info.affiliateDisclosure ?? ''}</Text>
    </View>
  );
}

/** Opens the chat and rooms for this match in a dialog; the page stays where it is. */
export function ChatButton({ matchId }: { matchId: string }) {
  return (
    <Pressable accessibilityRole="button" style={styles.wide} onPress={() => sheetOrGo(`/screen/screen_ai_rooms?matchId=${enc(matchId)}`)}>
      <Text style={styles.wideText}>{tr('Open chat and rooms panel')}</Text>
    </Pressable>
  );
}

/** After the final whistle: the next things to do. */
export function NextUp({ data }: { data: MatchExperience }) {
  const id = data.matchId;
  const rows: { t: string; s: string; b: string; on: () => void; hot?: boolean }[] = [
    { t: tr('Challenge a friend'), s: tr('For the next match'), b: tr('Challenge'), hot: true, on: () => sheetOrGo(`/predict/create?matchId=${enc(id)}`) },
    { t: tr('Rematch rooms'), s: tr('Talk it over with fans'), b: tr('Join'), on: () => sheetOrGo(`/screen/screen_ai_rooms?matchId=${enc(id)}`) },
    { t: tr('AI Coach review'), s: tr('Three things to try'), b: tr('Read'), on: () => sheetOrGo(`/coach/${enc(id)}`) },
    { t: tr('Ask the match analyst'), s: tr('Anything about this match'), b: tr('Ask'), on: () => openAssistant(`Sum up ${data.match.title} for me`) },
  ];
  return (
    <View style={styles.panel}>
      <View style={styles.head}>
        <View style={[styles.dot, { backgroundColor: `${colors.brand}22` }]}><MaterialIcons name="flag" size={18} color={colors.brand} /></View>
        <Text style={styles.title}>{tr('Next up')}</Text>
      </View>
      {rows.map(r => (
        <View key={r.t} style={styles.item}>
          <View style={{ flex: 1 }}><Text style={styles.itemName}>{r.t}</Text><Text style={styles.itemSub}>{r.s}</Text></View>
          <Pressable accessibilityRole="button" style={[styles.btn, r.hot && { backgroundColor: colors.brand, borderColor: colors.brand }]} onPress={r.on}>
            <Text style={[styles.btnText, r.hot && { color: colors.textInverse }]}>{r.b}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  badge: { borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 4 },
  badgeText: { color: colors.textInverse, fontSize: sizes.xs, fontWeight: '900', letterSpacing: 0.8 },
  extra: { color: colors.text, fontSize: sizes.s, flexShrink: 1, ...typography.mono },
  icon: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
  line: { color: colors.textMuted, fontSize: sizes.xs },
  banner: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.warning, backgroundColor: `${colors.warning}14`, padding: spacing.m },
  bannerText: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  panel: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: spacing.s },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, paddingHorizontal: 4, paddingBottom: 4 },
  dot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, backgroundColor: colors.ink, borderRadius: radius.md, padding: spacing.m },
  itemName: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  itemSub: { color: colors.textMuted, fontSize: sizes.xs },
  thumb: { width: 44, height: 44, borderRadius: radius.sm, backgroundColor: colors.surfaceHi },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  chipText: { fontSize: sizes.xs, fontWeight: '800' },
  btn: { minHeight: 36, minWidth: 64, paddingHorizontal: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: colors.text, fontSize: sizes.s, fontWeight: '800' },
  wide: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
  wideText: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
});
