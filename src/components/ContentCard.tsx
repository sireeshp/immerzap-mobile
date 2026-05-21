import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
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
  colors,
  fmtDuration,
  radius,
  shadows,
  sizes,
  spacing,
  typography,
} from '@/theme/tokens';
import type { ContentItem } from '@/types/content';
import { Badge } from './Badge';

interface ContentCardProps {
  item: ContentItem;
  /** Card layout variant. */
  variant?: 'tile' | 'feature' | 'list';
  /** Width override. Pass 'auto' to fill the parent. */
  width?: number | 'auto';
  /** Disable navigation (for previews / disabled states). */
  disableNav?: boolean;
}

const BLUR_HASH = 'L6Pj0^jE.AyE_3t7t7R**0o#DgR4';

export function ContentCard({
  item,
  variant = 'tile',
  width,
  disableNav = false,
}: ContentCardProps) {
  const info = item.info ?? {};
  const accent = accentForContent({
    isLive: info.isLive,
    is360: info.is360,
    badgeLabel: info.badgeLabel,
  });
  const duration = fmtDuration(info.durationSec);
  const thumbnail = info.thumbnailUrl || info.posterUrl;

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

  const cardHeight =
    variant === 'feature' ? 180 : variant === 'list' ? 90 : 110;

  function onPress() {
    if (disableNav) return;
    Haptics.selectionAsync().catch(() => undefined);
    if (item.moduleId && item.contentId) {
      router.push({
        pathname: '/detail/[moduleId]/[contentId]',
        params: { moduleId: item.moduleId, contentId: item.contentId },
      });
    }
  }

  // Horizontal "list" variant for bet/shop where info-density matters
  if (variant === 'list') {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [
        styles.listRow,
        pressed && styles.pressed,
      ]}>
        <View style={[styles.listMedia, { borderColor: `${accent}40` }]}>
          {thumbnail ? (
            <Image
              source={{ uri: thumbnail }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              placeholder={BLUR_HASH}
              transition={250}
            />
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface }]} />
          )}
          <LinearGradient
            colors={['transparent', colors.scrim]}
            style={StyleSheet.absoluteFill}
          />
        </View>
        <View style={styles.listText}>
          {info.badgeLabel && (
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
        </View>
      </Pressable>
    );
  }

  // Featured / tile variant
  const containerStyle: ViewStyle = {
    width: cardWidth as ViewStyle['width'],
    marginRight: width === 'auto' ? 0 : spacing.m,
  };

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        containerStyle,
        styles.cardBase,
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          styles.media,
          {
            height: cardHeight,
            borderColor: `${accent}30`,
            shadowColor: accent,
          },
          shadows.card,
        ]}
      >
        {thumbnail ? (
          <Image
            source={{ uri: thumbnail }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            placeholder={BLUR_HASH}
            transition={300}
          />
        ) : (
          <PlaceholderArt accent={accent} />
        )}

        {/* Bottom-up gradient for legibility */}
        <LinearGradient
          colors={['transparent', 'transparent', colors.scrim]}
          locations={[0, 0.45, 1]}
          style={StyleSheet.absoluteFill}
        />

        {/* Top-row chips */}
        <View style={styles.mediaTopRow}>
          {info.badgeLabel && (
            <Badge
              label={info.isLive ? 'LIVE' : info.badgeLabel}
              color={accent}
              variant="solid"
            />
          )}
          {info.isLocked && (
            <Badge label="🔒" color={colors.warning} variant="solid" />
          )}
        </View>

        {/* Bottom-right meta (duration or viewers) */}
        {(duration || info.isLive) && (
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
      </View>
    </Pressable>
  );
}

/** Minimal geometric placeholder when no thumbnail is provided. */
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
  cardBase: {
    // marginRight applied inline based on width="auto" case
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.985 }],
  },

  // Media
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
  },
  mediaBottomRight: {
    position: 'absolute',
    right: spacing.s,
    bottom: spacing.s,
  },

  // Live indicator
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.scrim,
    paddingHorizontal: spacing.s,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  liveText: {
    color: colors.text,
    fontSize: sizes.xs,
    ...typography.eyebrow,
  },

  // Duration
  durationPill: {
    backgroundColor: colors.scrim,
    paddingHorizontal: spacing.s,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  durationText: {
    color: colors.text,
    fontSize: sizes.xs,
    ...typography.mono,
  },

  // Text block
  textBlock: {
    marginTop: spacing.s,
    gap: 2,
  },
  title: {
    color: colors.text,
    fontSize: sizes.m,
    ...typography.bodyStrong,
    lineHeight: 18,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: sizes.s,
    ...typography.body,
  },

  // List row variant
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
  listText: {
    flex: 1,
    gap: 4,
  },
  listTitle: {
    color: colors.text,
    fontSize: sizes.m,
    ...typography.bodyStrong,
  },
  listSubtitle: {
    color: colors.textMuted,
    fontSize: sizes.s,
    ...typography.body,
  },
});
