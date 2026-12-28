/** Around the score: embedded streams with their attribution, the break banner, and the match's advert slots. */
import * as WebBrowser from 'expo-web-browser';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { api, ApiError } from '@/api/http';
import { AdBanner } from '@/components/AdBanner';
import { LiveCall, type Call } from '@/social/LiveCall';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import type { MatchExperience, MatchStream } from './api';
import { showTab } from './Tabs';
import { tr } from '@/i18n/tr';

/** The playing address with what the platform needs: Twitch wants the host of the page that holds the player. */
export function playerSrc(s: MatchStream, host: string): string | undefined {
  const e = s.embed;
  if (!e?.playerUrl) return undefined;
  if (e.type === 'twitch' || e.needsParent) return `${e.playerUrl}${e.playerUrl.includes('?') ? '&' : '?'}parent=${encodeURIComponent(host)}`;
  return e.playerUrl;
}

/** "Open on Twitch" / "Open on YouTube": the platform is read from the address, since `platform` can be empty. */
function OpenOn({ s }: { s: MatchStream }) {
  const url = s.embed?.pageUrl ?? s.openUrl ?? s.url;
  if (!url) return null;
  const host = (() => { try { return new URL(url).hostname; } catch { return ''; } })();
  const name = /twitch/.test(host) ? 'Twitch' : /youtu/.test(host) ? 'YouTube' : undefined;
  return (
    <Pressable accessibilityRole="link" onPress={() => { if (Platform.OS === 'web') window.open(url, '_blank', 'noopener'); else WebBrowser.openBrowserAsync(url).catch(() => undefined); }}>
      <Text style={[styles.small, { color: colors.brand, fontWeight: '800' }]}>{name ? `Open on ${name}` : tr('Open in browser')} ↗</Text>
    </Pressable>
  );
}

export function Embed({ s, auto }: { s: MatchStream; auto?: boolean }) {
  const [on, setOn] = useState(!!auto && Platform.OS === 'web' || (!!auto && s.embed?.type !== 'twitch'));
  const host = Platform.OS === 'web' ? window.location.hostname : 'immerzap.com';
  const src = playerSrc(s, host);
  const open = () => {
    // Twitch only plays on a page of a registered host, so on a phone its own page opens; YouTube plays here.
    if (Platform.OS !== 'web' && s.embed?.type === 'twitch') {
      if (s.embed.pageUrl) WebBrowser.openBrowserAsync(s.embed.pageUrl).catch(() => undefined);
      return;
    }
    setOn(v => !v);
  };
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Watch ${s.title ?? 'stream'}`} onPress={open} style={styles.row}>
        <Text style={styles.live}>▶</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>{s.title ?? s.by?.name ?? 'Live stream'}</Text>
          {s.attribution ? <Text style={styles.small}>{s.attribution}</Text> : null}
        </View>
        <Text style={styles.small}>{on ? 'Hide' : 'Watch'}</Text>
      </Pressable>
      {on && src ? (
        <View style={styles.player}>
          {Platform.OS === 'web'
            ? <iframe src={src} title={s.title ?? 'Live stream'} allowFullScreen style={{ border: 0, width: '100%', height: '100%' }} />
            : <WebView source={{ uri: src }} allowsFullscreenVideo mediaPlaybackRequiresUserAction={false} />}
        </View>
      ) : null}
      {/* A mature Twitch channel asks for a login inside the embed: the platform's own page is one tap away. */}
      <OpenOn s={s} />
      {/* The platform's own player, and who it comes from, stay in view under it. */}
      {on && s.attribution ? <Text style={styles.small}>{s.attribution}</Text> : null}
    </View>
  );
}

/** A stream on ImmerZap itself: ask the server for a viewing pass, then watch it in the app (view only). */
export function ImmerzapStream({ s }: { s: MatchStream }) {
  const [call, setCall] = useState<Call | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const watch = async () => {
    setBusy(true); setError(undefined);
    try {
      const r = await api<{ token: string; url: string }>(`/live/streams/${encodeURIComponent(s.id)}/watch`, { method: 'POST' });
      setCall({ url: r.url, token: r.token });
    } catch (e) { setError(e instanceof ApiError && e.status === 409 ? 'This stream is not live right now.' : e instanceof ApiError && e.status === 403 ? 'Follow the streamer to watch this one.' : e instanceof Error ? e.message : 'This stream is not available'); } finally { setBusy(false); }
  };
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Watch ${s.title ?? 'stream'}`} disabled={busy} onPress={watch} style={styles.row}>
        <Text style={styles.live}>▶</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>{s.title ?? s.by?.name ?? 'Live on ImmerZap'}</Text>
          {s.attribution ? <Text style={styles.small}>{s.attribution}</Text> : null}
        </View>
        <Text style={styles.small}>{busy ? 'Opening…' : 'Watch'}</Text>
      </Pressable>
      {error ? <Text style={styles.small}>{error}</Text> : null}
      <LiveCall call={call} viewOnly micOn={false} onClose={() => setCall(null)} />
    </View>
  );
}

export function MatchStreams({ data }: { data: MatchExperience; first?: boolean }) {
  // The experience can be a few minutes old and a broadcast can start or end at any time: ask for the list itself, often while live.
  const live = data.match.status === 'live';
  const fresh = useQuery({
    queryKey: ['match', data.matchId, 'streams'],
    queryFn: () => api<{ items?: MatchStream[] }>(`/sports/matches/${encodeURIComponent(data.matchId)}/streams`),
    // Broadcasts come and go during a match: read the list when the page opens and every 30 s while live, never trusting an old empty one.
    refetchInterval: live ? 30_000 : false,
    staleTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });
  const all = fresh.data ? fresh.data.items ?? [] : data.streams?.items ?? [];
  const items = all.filter(s => (s.kind === 'embed' && s.embed?.playerUrl) || s.kind === 'immerzap');
  if (!items.length) {
    // A live esports match with nothing to watch says so, instead of leaving a gap.
    const esports = data.experience.layout?.family === 'esports' || data.match.sport === 'generic';
    return live && esports && !fresh.isLoading ? <Text style={styles.small}>{tr('No stream to watch right now')}</Text> : null;
  }
  // The first stream plays by itself: nobody has to press Watch.
  return (
    <View style={{ gap: spacing.s }}>
      <Text style={styles.h}>{tr('Watch it live')}</Text>
      {items.map((s, i) => (s.kind === 'immerzap' ? <ImmerzapStream key={s.id} s={s} /> : <Embed key={s.id} s={s} auto={i === 0} />))}
    </View>
  );
}

/** While the match is on a break the server names (innings break, half time, map break), point to the things to do. */
export function BreakBanner({ data }: { data: MatchExperience }) {
  const b = data.experience.layout?.breaks;
  const now = data.match.lifecycle ?? data.match.status;
  if (!b?.lifecycles?.includes(now) && !b?.lifecycles?.includes(data.match.status)) return null;
  return (
    <Pressable accessibilityRole="button" style={styles.banner} onPress={() => showTab('together')}>
      <Text style={styles.bannerTitle}>{b?.bannerTitle ?? 'Break'}</Text>
      <Text style={styles.small}>{tr('Debates, mini-games and rooms while you wait ›')}</Text>
    </Pressable>
  );
}

/** The advert the server put in this slot of the match screen (nothing for plans without adverts). */
export function MatchAd({ data, slot }: { data: MatchExperience; slot: 'below_scoreboard' | 'below_picks' }) {
  const card = data.ads?.slots?.find(s => s.slot === slot)?.card;
  if (!card?.ad) return null;
  return <AdBanner item={card} placement={slot} />;
}

const styles = StyleSheet.create({
  h: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: spacing.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, minHeight: 44 },
  live: { color: colors.live, fontSize: sizes.l },
  title: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  player: { aspectRatio: 16 / 9, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.void },
  banner: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.predict, backgroundColor: `${colors.predict}1f`, padding: spacing.m, gap: 2 },
  bannerTitle: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
});
