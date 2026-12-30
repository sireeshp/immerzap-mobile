import { openItem } from './openItem';
import { useRef, useState, type ComponentRef } from 'react';
import * as Haptics from 'expo-haptics';
import { Image, type ImageContentFit } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import {
  accentForContent,
  videoColors as colors,
  fmtDuration,
  radius,
  shadows,
  sizes,
  spacing,
  typography,
} from '@/theme/tokens';
import type { ContentItem } from '@/types/content';
import { useSession, tierMeets } from '@/state/session';
import { track } from '@/analytics/tracker';
import { useAdView } from '@/analytics/ads';
import { AdBanner, isAdItem } from './AdBanner';
import { Badge } from './Badge';
import { CardActions } from './cardActions';
import { Credits } from './Credits';
import { tr } from '@/i18n/tr';

interface ContentCardProps {
  item: ContentItem;
  variant?: 'tile' | 'feature' | 'list';
  width?: number | 'auto';
  disableNav?: boolean;
  /** Picture height, and a list row's picture size, as the shelf asks. */
  height?: number;
  thumb?: { width: number; height: number };
  /** No space after the card: the shelf spaces them. */
  flush?: boolean;
}

const BLUR_HASH = 'L6Pj0^jE.AyE_3t7t7R**0o#DgR4';
const CONTENT_FIT: ImageContentFit = 'cover';

function ContentCardBase({
  item,
  variant = 'tile',
  width,
  disableNav = false,
  height,
  thumb,
  flush,
}: ContentCardProps) {
  const info = item.info ?? {};
  const session = useSession();
  const [imgError, setImgError] = useState(false);
  const box = useRef<ComponentRef<typeof View>>(null);
  useAdView(box, item);

  const accent = accentForContent({
    isLive: info.isLive,
    is360: info.is360,
    canEnableAR: info.canEnableAR,
    badgeLabel: info.badgeLabel,
    badgeColor: info.badgeColor,
  });
  const duration = fmtDuration(info.durationSec);
  const thumbnail = !imgError ? (item.ad?.imageUrl || info.thumbnailUrl || info.posterUrl) : undefined;
  const locked = !!info.isLocked && !tierMeets(session.tier, info.requiredTier);

  const cardWidth: number | `${number}%` | undefined =
    width === 'auto'
      ? '100%'
      : typeof width === 'number'
      ? width
      : variant === 'feature'
      ? 320
      : variant === 'list'
      ? undefined
      : 180;

  const cardHeight = height ?? (variant === 'feature' ? 180 : variant === 'list' ? 90 : 110);
  const watched = item.progressSec && item.durationSec ? Math.min(1, item.progressSec / item.durationSec) : 0;

  function onPress() {
    if (disableNav) return;
    Haptics.selectionAsync().catch(() => undefined);

    track({
      type: 'content_click',
      contentId: item.contentId,
      moduleId: item.moduleId,
      meta: { locked, variant },
    });

    if (!item.moduleId || !item.contentId) return;
    // Always navigate — the detail screen enforces the lock and shows the upsell.
    openItem(item);
  }

  const audience = item.audienceCount
    ? `${item.audienceCount.toLocaleString()} ${tr('watching')}${item.audienceSimulated ? ` ${tr('(demo)')}` : ''}`
    : '';
  const extra = (
    <>
      {item.ad ? <Text style={styles.subtitle}>{tr('Advertisement')}</Text> : null}
      {audience ? <Text style={styles.subtitle}>{audience}</Text> : null}
      <Credits list={item.collaborations} badge={item.sponsorBadge} />
    </>
  );

  const a11yLabel = [
    info.title ?? item.contentId,
    info.isLive ? 'live' : null,
    info.is360 ? '360 degree' : null,
    info.canEnableAR ? 'AR available' : null,
    locked ? `locked, requires ${info.requiredTier ?? 'premium'}` : null,
    duration ? duration : null,
  ]
    .filter(Boolean)
    .join(', ');

  // Horizontal "list" variant for bet/shop where info-density matters
  if (variant === 'list') {
    return (
      <View ref={box} collapsable={false}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={a11yLabel}
        accessibilityHint="Opens content details"
        onPress={onPress}
        style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}
      >
        <View style={[styles.listMedia, thumb, { borderColor: `${accent}40` }]}>
          {thumbnail ? (
            <Image
              source={{ uri: thumbnail }}
              style={StyleSheet.absoluteFill}
              contentFit={CONTENT_FIT}
              placeholder={BLUR_HASH}
              transition={250}
              onError={() => setImgError(true)}
            />
          ) : (
            <PlaceholderArt accent={accent} />
          )}
          <LinearGradient
            colors={['transparent', colors.scrim]}
            style={StyleSheet.absoluteFill}
          />
        </View>
        <View style={styles.listText}>
          {!!info.badgeLabel && (
            <Badge label={info.badgeLabel} color={accent} variant="soft" />
          )}
          <Text numberOfLines={1} style={styles.listTitle}>
            {info.title ?? item.contentId}
          </Text>
          {info.subtitle ? (
            <Text numberOfLines={1} style={styles.listSubtitle}>
              {info.subtitle}
            </Text>
          ) : null}
          {extra}
        </View>
      </Pressable>
      <CardActions item={item} />
      </View>
    );
  }

  // Featured / tile variant
  const containerStyle: ViewStyle = {
    width: cardWidth as ViewStyle['width'],
    marginRight: flush || width === 'auto' ? 0 : spacing.m,
  };

  return (
    <View ref={box} style={containerStyle} collapsable={false}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityHint="Opens content details"
      onPress={onPress}
      style={({ pressed }) => [
        styles.cardBase,
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          styles.media,
          { height: cardHeight, borderColor: `${accent}30`, shadowColor: accent },
          shadows.card,
        ]}
      >
        {thumbnail ? (
          <Image
            source={{ uri: thumbnail }}
            style={StyleSheet.absoluteFill}
            contentFit={CONTENT_FIT}
            placeholder={BLUR_HASH}
            transition={300}
            onError={() => setImgError(true)}
          />
        ) : (
          <PlaceholderArt accent={accent} />
        )}

        <LinearGradient
          colors={['transparent', 'transparent', colors.scrim]}
          locations={[0, 0.45, 1]}
          style={StyleSheet.absoluteFill}
        />

        {/* Top-row chips */}
        <View style={styles.mediaTopRow}>
          {!!info.badgeLabel && (
            <Badge
              label={info.isLive ? 'LIVE' : info.badgeLabel}
              color={accent}
              variant="solid"
            />
          )}
          {info.canEnableAR && (
            <Badge label={tr('AR')} color={colors.ar} variant="solid" />
          )}
          {locked && (
            <Badge label="🔒" color={colors.locked} variant="solid" />
          )}
        </View>

        {/* Bottom-right meta (duration or viewers) */}
        {(!!(duration || info.isLive)) && (
          <View style={styles.mediaBottomRight}>
            {info.isLive ? (
              <View style={styles.liveBadge}>
                <View style={[styles.liveDot, { backgroundColor: colors.live }]} />
                <Text style={styles.liveText}>
                  {info.liveViewers ? `${info.liveViewers}` : 'LIVE'}
                </Text>
              </View>
            ) : (
              <View style={styles.durationPill}>
                <Text style={styles.durationText}>{duration}</Text>
              </View>
            )}
          </View>
        )}
        {watched ? <View style={[styles.watched, { width: `${watched * 100}%` }]} /> : null}
      </View>

      <View style={styles.textBlock}>
        <Text numberOfLines={2} style={styles.title}>
          {info.title ?? item.contentId ?? 'Untitled'}
        </Text>
        {info.subtitle ? (
          <Text numberOfLines={1} style={styles.subtitle}>
            {info.subtitle}
          </Text>
        ) : null}
        {extra}
      </View>
    </Pressable>
    {/* Outside the card, so a screen reader can reach each button. */}
    <CardActions item={item} mainOnly={typeof cardWidth === 'number' && cardWidth < 160} />
    </View>
  );
}

function PlaceholderArt({ accent }: { accent: string }) {
  return (
    <LinearGradient
      colors={[colors.surface, colors.ink, `${accent}22`]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={StyleSheet.absoluteFill}
    />
  );
}

const styles = StyleSheet.create({
  cardBase: {},
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  media: {
    width: '100%',
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  mediaTopRow: {
    position: 'absolute',
    top: spacing.s,
    left: spacing.s,
    right: spacing.s,
    flexDirection: 'row',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  watched: { position: 'absolute', left: 0, bottom: 0, height: 3, backgroundColor: colors.brand },
  mediaBottomRight: { position: 'absolute', right: spacing.s, bottom: spacing.s },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.scrim,
    paddingHorizontal: spacing.s,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  liveText: { color: colors.text, fontSize: sizes.xs, ...typography.eyebrow },
  durationPill: {
    backgroundColor: colors.scrim,
    paddingHorizontal: spacing.s,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  durationText: { color: colors.text, fontSize: sizes.xs, ...typography.mono },
  textBlock: { marginTop: spacing.s, gap: 2 },
  title: {
    color: colors.text,
    fontSize: sizes.m,
    ...typography.bodyStrong,
    lineHeight: 18,
  },
  subtitle: { color: colors.textMuted, fontSize: sizes.s, ...typography.body },
  listRow: {
    flexDirection: 'row',
    gap: spacing.m,
    paddingVertical: spacing.s,
    alignItems: 'center',
  },
  listMedia: {
    width: 120,
    height: 70,
    borderRadius: radius.sm,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  listText: { flex: 1, gap: 4 },
  listTitle: { color: colors.text, fontSize: sizes.m, ...typography.bodyStrong },
  listSubtitle: { color: colors.textMuted, fontSize: sizes.s, ...typography.body },
});

/** An advert card is drawn by its own component (it rotates and is laid out by who pays); anything else is a content card. */
export function ContentCard(props: ContentCardProps) {
  return isAdItem(props.item) ? <AdBanner item={props.item} /> : <ContentCardBase {...props} />;
}
