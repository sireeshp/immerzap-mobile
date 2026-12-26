/** The adverts around a video that the server sends with its page: companion banner, pause advert, sponsor and end card. */
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Watched } from '@/analytics/attention';
import { track } from '@/analytics/tracker';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { AdCreative, ContentItem, EndCard, PlacedAd, SponsorPlacement } from '@/types/content';
import { tr } from '@/i18n/tr';

type Spot = 'companion' | 'pause' | 'sponsor' | 'endcard';

function count(name: 'impression' | 'companion_click', creative: AdCreative | undefined, contentId: string | undefined, spot: Spot) {
  const id = creative?.trackingId;
  if (!id) return;
  track({
    type: name === 'impression' ? 'ad_impression' : 'ad_click', name, contentId, trackingId: id,
    meta: { tracking_id: id, placement: spot, brand: creative.advertiserName },
  });
}

/** Counts one impression when shown; a tap is counted and opens the advertiser's page. */
function useAdvert(creative: AdCreative | undefined, contentId: string | undefined, spot: Spot) {
  useEffect(() => count('impression', creative, contentId, spot), [creative?.trackingId]);
  return (url: string | undefined = creative?.ctaUrl) => {
    count('companion_click', creative, contentId, spot);
    if (url?.startsWith('https://')) WebBrowser.openBrowserAsync(url).catch(() => undefined);
  };
}

export function AdCard({ ad, spot, contentId, onClose }: { ad: PlacedAd; spot: 'companion' | 'pause'; contentId?: string; onClose?: () => void }) {
  const open = useAdvert(ad.creative, contentId, spot);
  return (
    <Watched surface="ad" id={ad.creative?.trackingId} contentId={contentId} title={ad.creative?.advertiserName}>
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Advert: ${ad.creative?.advertiserName ?? 'Sponsor'}`} onPress={() => open(ad.clickUrl ?? ad.creative?.ctaUrl)}>
        {ad.imageUrl ? <Image source={ad.imageUrl} style={styles.image} contentFit="cover" /> : null}
        <Text style={styles.text}>{tr('AD ·')} {ad.creative?.advertiserName ?? 'Sponsor'}{ad.creative?.ctaLabel ? `  ·  ${ad.creative.ctaLabel} ›` : ''}</Text>
      </Pressable>
      {onClose ? (
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Close advert')} onPress={onClose} hitSlop={12} style={styles.close}>
          <Text style={styles.text}>✕</Text>
        </Pressable>
      ) : null}
    </View>
    </Watched>
  );
}

export function SponsorLine({ sponsor, contentId }: { sponsor: SponsorPlacement; contentId?: string }) {
  const open = useAdvert(sponsor.creative, contentId, 'sponsor');
  return (
    <Pressable accessibilityRole="button" style={styles.card} onPress={() => open()}>
      <Text style={styles.text}>{tr('Sponsored by')} {sponsor.provider ?? sponsor.creative?.advertiserName}{sponsor.creative?.ctaLabel ? `  ·  ${sponsor.creative.ctaLabel} ›` : ''}</Text>
    </Pressable>
  );
}

/** Seconds before the next video starts by itself. */
export const NEXT_IN = 6;

/** After the video: what plays next, who presented this one, and where to go. */
export function EndPanel({ card, next, contentId, onReplay }: { card?: EndCard; next?: ContentItem; contentId?: string; onReplay: () => void }) {
  const [left, setLeft] = useState(NEXT_IN);
  // Anything the person presses stops the countdown.
  const [held, setHeld] = useState(false);
  const playNext = () => router.replace(`/detail/${encodeURIComponent(next!.moduleId!)}/${encodeURIComponent(next!.contentId!)}?resume=0` as Href);
  useEffect(() => {
    if (!next || held) return;
    if (left <= 0) { playNext(); return; }
    const tick = setTimeout(() => setLeft(n => n - 1), 1000);
    return () => clearTimeout(tick);
  }, [next?.contentId, held, left]);
  const poster = next?.info?.posterUrl || next?.info?.thumbnailUrl || card?.imageUrl;

  return (
    <View style={styles.card}>
      {next ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Play ${next.info?.title}`} onPress={playNext} style={styles.next}>
          {poster ? <Image source={poster} style={styles.thumb} contentFit="cover" /> : null}
          <View style={styles.nextText}>
            <Text style={styles.text}>{held ? 'UP NEXT' : `UP NEXT IN ${left}`}</Text>
            <Text style={styles.title} numberOfLines={2}>{next.info?.title}</Text>
            <Text style={styles.play}>{tr('▶ Play now')}</Text>
          </View>
        </Pressable>
      ) : card?.imageUrl ? <Image source={card.imageUrl} style={styles.image} contentFit="cover" /> : null}
      {card?.title && !next ? <Text style={styles.title}>{card.title}</Text> : null}
      {card?.subtitle ? <Text style={styles.text}>{card.subtitle}</Text> : null}
      <View style={styles.row}>
        {next && !held ? (
          <Pressable accessibilityRole="button" onPress={() => setHeld(true)} style={styles.button}><Text style={styles.text}>{tr('CANCEL')}</Text></Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={onReplay} style={styles.button}><Text style={styles.text}>{tr('WATCH AGAIN')}</Text></Pressable>
        {card?.ctas?.map((c, i) => <EndButton key={i} cta={c} contentId={contentId} onOpen={() => setHeld(true)} />)}
      </View>
    </View>
  );
}

function EndButton({ cta, contentId, onOpen }: { cta: NonNullable<EndCard['ctas']>[number]; contentId?: string; onOpen: () => void }) {
  const open = useAdvert(cta.creative, contentId, 'endcard');
  return (
    <Pressable accessibilityRole="button" style={styles.button} onPress={() => { onOpen(); open(cta.ctaUrl); }}>
      <Text style={styles.text}>{(cta.label ?? 'Visit').toUpperCase()}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  next: { flexDirection: 'row', gap: spacing.m, alignItems: 'center' },
  thumb: { width: '42%', maxWidth: 240, aspectRatio: 16 / 9, borderRadius: radius.sm },
  nextText: { flex: 1, gap: spacing.xs },
  play: { color: colors.brand, fontSize: sizes.s, fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s, marginTop: spacing.xs },
  card: { marginHorizontal: spacing.l, marginTop: spacing.s, padding: spacing.s, gap: spacing.xs, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink },
  image: { width: '100%', height: 90, borderRadius: radius.sm },
  title: { color: colors.text, fontSize: sizes.m, ...typography.title },
  text: { color: colors.textMuted, fontSize: sizes.xs, ...typography.eyebrow },
  close: { position: 'absolute', right: spacing.s, top: spacing.s },
  button: { alignSelf: 'flex-start', borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.m, paddingVertical: 6 },
});
