import { useRoomy } from '@/theme/roomy';
import { openItem } from './openItem';
import { useState } from 'react';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
import type { CardSize, ContentItem } from '@/types/content';
import { useSession, tierMeets } from '@/state/session';
import { track } from '@/analytics/tracker';
import { Badge } from './Badge';
import { CardActions } from './cardActions';
import { Credits } from './Credits';
import { HERO_HEIGHT } from './shelf';
import { tr } from '@/i18n/tr';

interface FeaturedHeroProps {
  item: ContentItem;
  size?: CardSize;
}

export function FeaturedHero({ item, size = 'large' }: FeaturedHeroProps) {
  const { large, gutter } = useRoomy();
  const small = size === 'small';
  const info = item.info ?? {};
  const session = useSession();
  const [imgError, setImgError] = useState(false);

  const accent = accentForContent({
    isLive: info.isLive,
    is360: info.is360,
    canEnableAR: info.canEnableAR,
    badgeLabel: info.badgeLabel,
    badgeColor: info.badgeColor,
  });
  const thumbnail = !imgError ? (info.posterUrl || info.thumbnailUrl) : undefined;
  const duration = fmtDuration(info.durationSec);
  const locked = !!info.isLocked && !tierMeets(session.tier, info.requiredTier);

  function onPress() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    track({
      type: 'content_click',
      contentId: item.contentId,
      moduleId: item.moduleId,
      meta: { locked, variant: 'featured' },
    });
    if (item.contentId) openItem(item);
  }

  const ctaLabel = locked ? tr('UNLOCK') : info.canEnableAR ? tr('WATCH IN AR') : tr('WATCH');
  const ctaIcon = locked ? 'lock' : info.canEnableAR ? 'view-in-ar' : info.is360 ? 'vrpano' : 'play-arrow';

  return (
    <View style={[styles.wrap, { marginHorizontal: gutter }]}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${info.title ?? item.contentId ?? 'Featured content'}, ${locked ? 'locked' : 'play'}`}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <View style={[styles.media, { height: Math.round(HERO_HEIGHT[size] * (large ? 1.5 : 1)), borderColor: `${accent}50`, shadowColor: accent }, shadows.card]}>
        {thumbnail ? (
          <Image
            source={{ uri: thumbnail }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={400}
            onError={() => setImgError(true)}
          />
        ) : (
          <LinearGradient
            colors={[colors.surface, colors.ink, `${accent}33`]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        )}
        <LinearGradient
          colors={['transparent', 'transparent', 'rgba(6,7,12,0.95)']}
          locations={[0, 0.3, 1]}
          style={StyleSheet.absoluteFill}
        />

        {/* Top badges */}
        <View style={styles.topRow}>
          {!!info.badgeLabel && (
            <Badge
              label={info.isLive ? 'LIVE' : info.badgeLabel}
              color={accent}
              size="md"
            />
          )}
          {info.canEnableAR && (
            <Badge label={tr('AR')} color={colors.ar} size="md" />
          )}
          {!!duration && !info.isLive && (
            <Badge label={duration} color={colors.glassMed} variant="soft" size="md" />
          )}
        </View>

        {/* Bottom content */}
        <View style={styles.bottomBlock}>
          {info.subtitle ? (
            <Text style={styles.eyebrow} numberOfLines={1}>
              {info.subtitle}
            </Text>
          ) : null}
          <Text style={[styles.title, small && styles.titleSmall]} numberOfLines={small ? 1 : 2}>
            {info.title ?? item.contentId}
          </Text>

          <View style={styles.ctaRow}>
            <View style={[styles.cta, { backgroundColor: accent }]}>
              <MaterialIcons name={ctaIcon as any} size={20} color={colors.textInverse} />
              <Text style={styles.ctaText}>{ctaLabel}</Text>
            </View>
            {info.description && !small ? (
              <Text style={styles.descSnippet} numberOfLines={1}>
                {info.description}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    </Pressable>
    <Credits list={item.collaborations} badge={item.sponsorBadge} />
    {/* The picture itself is the main button; these are the others. */}
    <CardActions item={{ ...item, actions: item.actions?.slice(1) }} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: spacing.l, marginBottom: spacing.l, gap: spacing.xs },
  pressed: { opacity: 0.95, transform: [{ scale: 0.995 }] },
  media: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    backgroundColor: colors.surface,
  },
  topRow: {
    position: 'absolute',
    top: spacing.l,
    left: spacing.l,
    right: spacing.l,
    flexDirection: 'row',
    gap: spacing.s,
    flexWrap: 'wrap',
  },
  bottomBlock: {
    position: 'absolute',
    left: spacing.l,
    right: spacing.l,
    bottom: spacing.l,
    gap: spacing.s,
  },
  eyebrow: { color: colors.textMuted, fontSize: sizes.s, ...typography.eyebrow },
  title: {
    color: colors.text,
    fontSize: sizes.xxxl,
    lineHeight: 36,
    ...typography.display,
  },
  titleSmall: { fontSize: sizes.xl, lineHeight: 24 },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.m,
    marginTop: spacing.s,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.s,
    borderRadius: radius.pill,
    gap: 4,
  },
  ctaText: { color: colors.textInverse, fontSize: sizes.s, ...typography.eyebrow },
  descSnippet: { flex: 1, color: colors.textMuted, fontSize: sizes.s },
});
