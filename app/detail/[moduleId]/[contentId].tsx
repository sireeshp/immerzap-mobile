import { router, useLocalSearchParams } from 'expo-router';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useState } from 'react';
import { useVideoPlayer, VideoView } from 'expo-video';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as WebBrowser from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useContentDetail } from '@/api/client';
import { Badge } from '@/components/Badge';
import { ContextPanelView } from '@/components/ContextPanelView';
import { ContainerSkeleton, ErrorState } from '@/components/States';
import {
  accentForContent,
  colors,
  fmtDuration,
  radius,
  sizes,
  spacing,
  typography,
} from '@/theme/tokens';

export default function DetailScreen() {
  const { moduleId, contentId } = useLocalSearchParams<{
    moduleId: string;
    contentId: string;
  }>();

  const { data, isLoading, isError, error, refetch } = useContentDetail(
    moduleId,
    contentId,
  );

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <TopBar />
      {isLoading ? (
        <ContainerSkeleton />
      ) : isError ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data?.item ? (
        <DetailBody data={data} />
      ) : (
        <ErrorState error={new Error('Content not found')} />
      )}
    </SafeAreaView>
  );
}

function TopBar() {
  return (
    <View style={styles.topBar}>
      <Pressable
        style={styles.iconButton}
        onPress={() => {
          Haptics.selectionAsync().catch(() => undefined);
          router.back();
        }}
      >
        <MaterialIcons name="close" size={24} color={colors.text} />
      </Pressable>
      <View style={{ flex: 1 }} />
      <Pressable style={styles.iconButton}>
        <MaterialIcons name="share" size={22} color={colors.text} />
      </Pressable>
      <Pressable style={styles.iconButton}>
        <MaterialIcons name="favorite-border" size={22} color={colors.text} />
      </Pressable>
    </View>
  );
}

function DetailBody({ data }: { data: NonNullable<ReturnType<typeof useContentDetail>['data']> }) {
  const item = data.item!;
  const info = item.info ?? {};
  const accent = accentForContent({
    isLive: info.isLive,
    is360: info.is360,
    badgeLabel: info.badgeLabel,
  });
  const duration = fmtDuration(info.durationSec);

  const [isPlaying, setIsPlaying] = useState(false);
  const videoUri = info.primaryUrl ?? '';

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
    >
      {isPlaying ? (
        <InlineVideoPlayer uri={videoUri} accent={accent} />
      ) : (
        <PosterHero
          posterUrl={info.posterUrl || info.thumbnailUrl}
          accent={accent}
          onPlay={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
            if (videoUri) setIsPlaying(true);
            else if (info.actionUrl) WebBrowser.openBrowserAsync(info.actionUrl).catch(() => undefined);
          }}
          is360={info.is360}
        />
      )}

      <View style={styles.metaBlock}>
        <View style={styles.metaRow}>
          {info.badgeLabel && (
            <Badge
              label={info.isLive ? 'LIVE' : info.badgeLabel}
              color={accent}
              size="md"
            />
          )}
          {duration && !info.isLive && (
            <Text style={styles.metaPill}>{duration}</Text>
          )}
          {info.contentRating && (
            <Text style={styles.metaPill}>{info.contentRating}</Text>
          )}
          {info.language && (
            <Text style={styles.metaPill}>{info.language.toUpperCase()}</Text>
          )}
        </View>

        <Text style={styles.title}>{info.title ?? item.contentId}</Text>

        {info.subtitle ? <Text style={styles.subtitle}>{info.subtitle}</Text> : null}

        {info.description && info.description !== info.title ? (
          <Text style={styles.description}>{info.description}</Text>
        ) : null}

        <ActionRow item={item} accent={accent} onPlay={() => setIsPlaying(true)} />
      </View>

      {/* AR / VR placeholder — coming later */}
      <ImmersiveTeaser accent={accent} is360={info.is360} />

      {/* Context panels */}
      {(data.contextPanels ?? []).length > 0 && (
        <View style={styles.panelsBlock}>
          <Text style={styles.sectionEyebrow}>CONTEXT</Text>
          {(data.contextPanels ?? [])
            .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99))
            .map((panel, i) => (
              <ContextPanelView key={`${panel.panelId}-${i}`} panel={panel} />
            ))}
        </View>
      )}

      {/* Premium upsell */}
      {data.premiumUpsell?.enabled && <UpsellCard upsell={data.premiumUpsell} />}

      <View style={{ height: 100 }} />
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Poster + play button (pre-play)
// ─────────────────────────────────────────────────────────────────────────────

function PosterHero({
  posterUrl,
  accent,
  onPlay,
  is360,
}: {
  posterUrl?: string;
  accent: string;
  onPlay: () => void;
  is360?: boolean;
}) {
  return (
    <Pressable onPress={onPlay} style={styles.poster}>
      {posterUrl ? (
        <Image
          source={{ uri: posterUrl }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={400}
        />
      ) : (
        <LinearGradient
          colors={[colors.surface, colors.ink]}
          style={StyleSheet.absoluteFill}
        />
      )}
      <LinearGradient
        colors={['rgba(6,7,12,0.4)', 'transparent', 'rgba(6,7,12,0.7)']}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.playButton, { backgroundColor: accent }]}>
        <MaterialIcons
          name={is360 ? 'vrpano' : 'play-arrow'}
          size={36}
          color={colors.textInverse}
        />
      </View>
      {is360 && (
        <View style={styles.is360Badge}>
          <Text style={[styles.is360Text, { color: accent }]}>360° VIDEO</Text>
        </View>
      )}
    </Pressable>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Inline video player
// ─────────────────────────────────────────────────────────────────────────────

function InlineVideoPlayer({ uri, accent }: { uri: string; accent: string }) {
  const [aspectHeight, setAspectHeight] = useState(220);

  const player = useVideoPlayer(uri, p => {
    p.loop = false;
    p.play();
  });

  function onLayout(e: LayoutChangeEvent) {
    const w = e.nativeEvent.layout.width;
    setAspectHeight((w * 9) / 16);
  }

  return (
    <View
      onLayout={onLayout}
      style={[styles.videoFrame, { height: aspectHeight, borderColor: `${accent}66` }]}
    >
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        nativeControls
        allowsFullscreen
        allowsPictureInPicture
      />
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Action row (Play, AR, VR, Share)
// ─────────────────────────────────────────────────────────────────────────────

function ActionRow({ item, accent, onPlay }: { item: any; accent: string; onPlay: () => void }) {
  const info = item.info ?? {};
  return (
    <View style={styles.actionRow}>
      <Pressable
        style={[styles.primaryAction, { backgroundColor: accent }]}
        onPress={onPlay}
      >
        <MaterialIcons name="play-arrow" size={22} color={colors.textInverse} />
        <Text style={styles.primaryActionText}>WATCH NOW</Text>
      </Pressable>

      <View style={styles.secondaryActions}>
        <ActionChip
          icon="view-in-ar"
          label="AR"
          disabled
          tooltip="coming soon"
        />
        <ActionChip
          icon="vrpano"
          label="VR"
          disabled
          tooltip="coming soon"
        />
        {info.commerce?.purchaseUrl && (
          <ActionChip
            icon="shopping-cart"
            label="BUY"
            onPress={() =>
              WebBrowser.openBrowserAsync(info.commerce.purchaseUrl).catch(() => undefined)
            }
          />
        )}
      </View>
    </View>
  );
}

function ActionChip({
  icon,
  label,
  onPress,
  disabled,
  tooltip,
}: {
  icon: any;
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  tooltip?: string;
}) {
  return (
    <Pressable
      style={[styles.chip, disabled && { opacity: 0.45 }]}
      onPress={onPress}
      disabled={disabled}
    >
      <MaterialIcons name={icon} size={18} color={colors.text} />
      <View>
        <Text style={styles.chipLabel}>{label}</Text>
        {tooltip && <Text style={styles.chipTooltip}>{tooltip}</Text>}
      </View>
    </Pressable>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Immersive teaser - AR/VR coming soon
// ─────────────────────────────────────────────────────────────────────────────

function ImmersiveTeaser({ accent, is360 }: { accent: string; is360?: boolean }) {
  if (!is360) return null;
  return (
    <View style={[styles.teaser, { borderColor: `${accent}55` }]}>
      <View style={styles.teaserLeft}>
        <Text style={[styles.teaserEyebrow, { color: accent }]}>IMMERSIVE</Text>
        <Text style={styles.teaserTitle}>Watch in AR on a 200" virtual screen</Text>
        <Text style={styles.teaserBody}>
          Coming to mobile in the next release. Available now on Quest.
        </Text>
      </View>
      <MaterialIcons name="view-in-ar" size={40} color={accent} />
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Premium upsell card
// ─────────────────────────────────────────────────────────────────────────────

function UpsellCard({ upsell }: { upsell: any }) {
  return (
    <View style={styles.upsell}>
      <Text style={styles.upsellEyebrow}>PREMIUM</Text>
      <Text style={styles.upsellTitle}>{upsell.title}</Text>
      <Text style={styles.upsellBody}>{upsell.bodyText}</Text>
      {(upsell.bulletPoints ?? []).slice(0, 3).map((b: string, i: number) => (
        <View key={i} style={styles.upsellBullet}>
          <MaterialIcons name="check" size={16} color={colors.brand} />
          <Text style={styles.upsellBulletText}>{b}</Text>
        </View>
      ))}
      <Pressable
        style={styles.upsellCta}
        onPress={() =>
          upsell.ctaUrl &&
          WebBrowser.openBrowserAsync(upsell.ctaUrl).catch(() => undefined)
        }
      >
        <Text style={styles.upsellCtaText}>{upsell.ctaLabel ?? 'START FREE TRIAL'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.void,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.m,
    paddingVertical: spacing.s,
    gap: spacing.s,
  },
  iconButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.glassLight,
  },
  scroll: {
    paddingBottom: spacing.xxxl,
  },

  // Poster
  poster: {
    height: 260,
    marginHorizontal: spacing.l,
    borderRadius: radius.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  playButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },
  is360Badge: {
    position: 'absolute',
    bottom: spacing.m,
    right: spacing.m,
    backgroundColor: colors.scrim,
    paddingHorizontal: spacing.s,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  is360Text: {
    fontSize: sizes.xs,
    ...typography.eyebrow,
  },

  // Video
  videoFrame: {
    marginHorizontal: spacing.l,
    backgroundColor: '#000',
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },

  // Meta
  metaBlock: {
    paddingHorizontal: spacing.l,
    paddingTop: spacing.l,
    gap: spacing.s,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
  },
  metaPill: {
    color: colors.textMuted,
    fontSize: sizes.xs,
    ...typography.eyebrow,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.s,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  title: {
    color: colors.text,
    fontSize: sizes.xxxl,
    lineHeight: 36,
    ...typography.display,
    marginTop: spacing.s,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: sizes.m,
    ...typography.body,
  },
  description: {
    color: colors.textMuted,
    fontSize: sizes.m,
    lineHeight: 22,
    marginTop: spacing.s,
    ...typography.body,
  },

  // Actions
  actionRow: {
    marginTop: spacing.l,
    gap: spacing.m,
  },
  primaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.m,
    borderRadius: radius.pill,
    gap: spacing.s,
  },
  primaryActionText: {
    color: colors.textInverse,
    fontSize: sizes.m,
    ...typography.eyebrow,
  },
  secondaryActions: {
    flexDirection: 'row',
    gap: spacing.s,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.m,
    paddingVertical: spacing.s,
    borderRadius: radius.md,
    flex: 1,
    justifyContent: 'center',
  },
  chipLabel: {
    color: colors.text,
    fontSize: sizes.s,
    ...typography.eyebrow,
  },
  chipTooltip: {
    color: colors.textDim,
    fontSize: 9,
    ...typography.eyebrow,
  },

  // Teaser
  teaser: {
    marginTop: spacing.xl,
    marginHorizontal: spacing.l,
    padding: spacing.l,
    borderRadius: radius.lg,
    borderWidth: 1,
    backgroundColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.l,
  },
  teaserLeft: {
    flex: 1,
    gap: spacing.xs,
  },
  teaserEyebrow: {
    fontSize: sizes.xs,
    ...typography.eyebrow,
  },
  teaserTitle: {
    color: colors.text,
    fontSize: sizes.l,
    ...typography.bodyStrong,
  },
  teaserBody: {
    color: colors.textMuted,
    fontSize: sizes.s,
    ...typography.body,
  },

  // Panels
  panelsBlock: {
    marginTop: spacing.xl,
  },
  sectionEyebrow: {
    color: colors.textDim,
    fontSize: sizes.xs,
    ...typography.eyebrow,
    paddingHorizontal: spacing.l,
    marginBottom: spacing.m,
  },

  // Upsell
  upsell: {
    marginTop: spacing.xl,
    marginHorizontal: spacing.l,
    padding: spacing.l,
    borderRadius: radius.lg,
    backgroundColor: colors.ink,
    borderWidth: 1,
    borderColor: colors.brand,
    gap: spacing.s,
  },
  upsellEyebrow: {
    color: colors.brand,
    fontSize: sizes.xs,
    ...typography.eyebrow,
  },
  upsellTitle: {
    color: colors.text,
    fontSize: sizes.xl,
    ...typography.title,
  },
  upsellBody: {
    color: colors.textMuted,
    fontSize: sizes.s,
    ...typography.body,
    marginBottom: spacing.s,
  },
  upsellBullet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
  },
  upsellBulletText: {
    color: colors.text,
    fontSize: sizes.s,
  },
  upsellCta: {
    marginTop: spacing.m,
    backgroundColor: colors.brand,
    paddingVertical: spacing.m,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  upsellCtaText: {
    color: colors.textInverse,
    ...typography.eyebrow,
    fontSize: sizes.s,
  },
});
