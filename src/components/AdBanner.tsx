/**
 * The advert card. The server sends one card with up to five adverts in `ad.rotation`; they take turns every `rotateSec`.
 * How each is drawn follows who pays for it (`adType`, `placementHint.style`): a wide banner for sold adverts and our own,
 * a product tile for partner offers, a thin strip for exchange fill. Views and taps are counted per advert shown.
 */
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { trackAd, useAdView } from '@/analytics/ads';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import type { ContentItem } from '@/types/content';
import { tr } from '@/i18n/tr';

interface Shown {
  advertiserName?: string; title?: string; subtitle?: string; imageUrl?: string; ctaUrl?: string; ctaLabel?: string; trackingId?: string;
  sponsored?: boolean; adType?: string; placementHint?: { style?: string; size?: string };
}

export const isAdItem = (item: ContentItem) => !!item.ad && (item.contentType === 'ad.banner' || item.moduleType === 'AdBanner');

type Style = 'banner' | 'product' | 'strip';
/** The server's style, else the one its type implies. */
export function adStyle(a: Shown): Style {
  const s = a.placementHint?.style;
  if (s === 'banner' || s === 'product' || s === 'strip') return s;
  return a.adType === 'partner' ? 'product' : a.adType === 'exchange' ? 'strip' : 'banner';
}

function One({ item, ad, placement }: { item: ContentItem; ad: Shown; placement: string }) {
  const box = useRef<ComponentRef<typeof View>>(null);
  // One impression for each advert, once it has been on screen; each advert is its own mount (see `key` below).
  const counted = { ...item, ad: { ...item.ad, ...ad } };
  useAdView(box, counted, placement);
  const style = adStyle(ad);
  const title = ad.title ?? item.info?.title;
  const open = () => {
    // These links are the server's own: it counts the tap (and tells the exchange), so the app sends no click of its own.
    if (!/\/ads\/click\/|\/partner-perks\/ad-click\//.test(ad.ctaUrl ?? '')) trackAd(counted, 'companion_click', placement);
    // A partner advert's address is the server's own link: it counts the tap and sends the person on, so it is opened as it is.
    if (ad.ctaUrl?.startsWith('https://')) WebBrowser.openBrowserAsync(ad.ctaUrl).catch(() => undefined);
  };
  const label = ad.ctaLabel ?? (style === 'product' ? 'Shop now' : 'Learn more');
  const tag = ad.sponsored || ad.adType === 'partner' ? 'Partner link' : 'Advertisement';
  if (style === 'strip') {
    return (
      <View ref={box} collapsable={false}>
        <Pressable accessibilityRole="link" accessibilityLabel={title ?? ad.advertiserName ?? "Advertisement"} style={styles.strip} onPress={open}>
          <Text style={styles.tag}>{tr('AD')}</Text>
          <Text style={styles.stripText} numberOfLines={1}>{title ?? ad.advertiserName}</Text>
          <Text style={styles.cta}>{label} ›</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View ref={box} collapsable={false}>
      <Pressable accessibilityRole="link" accessibilityLabel={title ?? ad.advertiserName ?? "Advertisement"} style={[styles.card, style === 'product' && styles.product]} onPress={open}>
        {ad.imageUrl ? <Image source={ad.imageUrl} style={style === 'product' ? styles.square : styles.wide} contentFit={style === 'product' ? 'contain' : 'cover'} /> : null}
        <View style={styles.body}>
          <Text style={styles.tag}>{tag}{ad.advertiserName ? ` · ${ad.advertiserName}` : ''}</Text>
          {title ? <Text style={styles.title} numberOfLines={2}>{title}</Text> : null}
          {ad.subtitle ? <Text style={styles.sub} numberOfLines={2}>{ad.subtitle}</Text> : null}
          <View style={styles.button}><Text style={styles.buttonText}>{label}</Text></View>
        </View>
      </Pressable>
    </View>
  );
}

/** `placement` names where it sits (shelf, below_scoreboard, below_picks) for the count. */
export function AdBanner({ item, placement = 'shelf' }: { item: ContentItem; placement?: string }) {
  const list: Shown[] = item.ad?.rotation?.ads?.length ? item.ad.rotation.ads : [item.ad as Shown];
  const every = Math.max(5, item.ad?.rotation?.rotateSec ?? 20) * 1000;
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (list.length < 2) return;
    const t = setInterval(() => setAt(n => n + 1), every);
    return () => clearInterval(t);
  }, [list.length, every]);
  const ad = list[at % list.length]!;
  return <One key={ad.trackingId ?? at} item={item} ad={ad} placement={placement} />;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  product: { flexDirection: 'row' },
  wide: { width: '100%', aspectRatio: 16 / 6 },
  // A fixed square: a percentage height inside a row grew without limit on phones and pushed the words off the card.
  square: { width: 110, height: 110, flexShrink: 0, backgroundColor: colors.surfaceHi },
  body: { flex: 1, padding: spacing.m, gap: 4 },
  tag: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '700' },
  title: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  sub: { color: colors.textMuted, fontSize: sizes.s },
  button: { alignSelf: 'flex-start', marginTop: 4, minHeight: 36, paddingHorizontal: spacing.l, borderRadius: radius.pill, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: colors.void, fontSize: sizes.s, fontWeight: '800' },
  strip: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, minHeight: 40, paddingHorizontal: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  stripText: { flex: 1, color: colors.text, fontSize: sizes.s },
  cta: { color: colors.brand, fontSize: sizes.s, fontWeight: '700' },
});
