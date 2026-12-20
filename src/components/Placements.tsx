/** The adverts around a video that the server sends with its page: companion banner, pause advert, sponsor and end card. */
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Watched } from '@/analytics/attention';
import { track } from '@/analytics/tracker';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { AdCreative, EndCard, PlacedAd, SponsorPlacement } from '@/types/content';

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
        <Text style={styles.text}>AD · {ad.creative?.advertiserName ?? 'Sponsor'}{ad.creative?.ctaLabel ? `  ·  ${ad.creative.ctaLabel} ›` : ''}</Text>
      </Pressable>
      {onClose ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Close advert" onPress={onClose} hitSlop={12} style={styles.close}>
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
      <Text style={styles.text}>Sponsored by {sponsor.provider ?? sponsor.creative?.advertiserName}{sponsor.creative?.ctaLabel ? `  ·  ${sponsor.creative.ctaLabel} ›` : ''}</Text>
    </Pressable>
  );
}

/** After the video: who presented it and where to go next. */
export function EndPanel({ card, contentId, onReplay }: { card: EndCard; contentId?: string; onReplay: () => void }) {
  return (
    <View style={styles.card}>
      {card.imageUrl ? <Image source={card.imageUrl} style={styles.image} contentFit="cover" /> : null}
      <Text style={styles.title}>{card.title}</Text>
      {card.subtitle ? <Text style={styles.text}>{card.subtitle}</Text> : null}
      {card.ctas?.map((c, i) => <EndButton key={i} cta={c} contentId={contentId} />)}
      <Pressable accessibilityRole="button" onPress={onReplay} style={styles.button}><Text style={styles.text}>WATCH AGAIN</Text></Pressable>
    </View>
  );
}

function EndButton({ cta, contentId }: { cta: NonNullable<EndCard['ctas']>[number]; contentId?: string }) {
  const open = useAdvert(cta.creative, contentId, 'endcard');
  return (
    <Pressable accessibilityRole="button" style={styles.button} onPress={() => open(cta.ctaUrl)}>
      <Text style={styles.text}>{(cta.label ?? 'Visit').toUpperCase()}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.l, marginTop: spacing.s, padding: spacing.s, gap: spacing.xs, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink },
  image: { width: '100%', height: 90, borderRadius: radius.sm },
  title: { color: colors.text, fontSize: sizes.m, ...typography.title },
  text: { color: colors.textMuted, fontSize: sizes.xs, ...typography.eyebrow },
  close: { position: 'absolute', right: spacing.s, top: spacing.s },
  button: { alignSelf: 'flex-start', borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.m, paddingVertical: 6 },
});
