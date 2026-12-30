import { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { useRoomy } from '@/theme/roomy';
import { tr } from '@/i18n/tr';

/** Shimmering rectangle skeleton. */
export function SkeletonBlock({
  width = '100%',
  height = 100,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  style?: any;
}) {
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 1200, useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0, duration: 1200, useNativeDriver: true }),
      ]),
    ).start();
  }, [shimmer]);

  const opacity = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 0.65],
  });

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          backgroundColor: colors.surface,
          borderRadius: radius.md,
          opacity,
        },
        style,
      ]}
    />
  );
}

/** A section heading bar and a row of cards that runs off the edge, as Home draws them. */
export function ModuleRowSkeleton({ card = { width: 300, height: 200 }, count = 4 }: { card?: { width: number; height: number }; count?: number }) {
  const { gutter } = useRoomy();
  return (
    <View style={styles.skelSection}>
      <SkeletonBlock width={140} height={20} style={{ marginBottom: spacing.m, marginHorizontal: gutter }} />
      <View style={[styles.skelRow, { paddingHorizontal: gutter, overflow: 'hidden' }]}>
        {Array.from({ length: count }, (_, i) => (
          <SkeletonBlock key={i} width={card.width} height={card.height} style={{ marginRight: spacing.m, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border }} />
        ))}
      </View>
    </View>
  );
}

/** Home while it loads: the same rows of cards, in the same sizes, so nothing jumps when the data arrives. */
export function ContainerSkeleton() {
  return (
    <View style={{ paddingTop: spacing.l, width: '100%', maxWidth: 1400, alignSelf: 'center' }}>
      <ModuleRowSkeleton card={{ width: 340, height: 480 }} count={3} />
      <ModuleRowSkeleton card={{ width: 300, height: 230 }} count={3} />
      <ModuleRowSkeleton card={{ width: 300, height: 170 }} count={3} />
      <ModuleRowSkeleton card={{ width: 260, height: 210 }} count={4} />
      <ModuleRowSkeleton card={{ width: 300, height: 230 }} count={3} />
    </View>
  );
}

interface EmptyStateProps {
  icon?: keyof typeof MaterialIcons.glyphMap;
  title: string;
  body?: string;
  ctaLabel?: string;
  onCta?: () => void;
}

export function EmptyState({ icon = 'inbox', title, body, ctaLabel, onCta }: EmptyStateProps) {
  return (
    <View style={styles.empty}>
      <MaterialIcons name={icon} size={48} color={colors.textDim} />
      <Text style={styles.emptyTitle}>{title}</Text>
      {body ? <Text style={styles.emptyBody}>{body}</Text> : null}
      {ctaLabel && onCta ? (
        <TouchableOpacity style={styles.emptyCta} onPress={onCta}>
          <Text style={styles.emptyCtaText}>{ctaLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
}

export function ErrorState({ error, onRetry }: ErrorStateProps) {
  const msg =
    error instanceof Error ? error.message : 'Something went wrong loading this.';
  return (
    <View style={styles.empty}>
      <MaterialIcons name="cloud-off" size={48} color={colors.live} />
      <Text style={styles.emptyTitle}>{tr('Couldn&rsquo;t load').replace('&rsquo;', '’')}</Text>
      <Text style={styles.emptyBody} numberOfLines={3}>
        {msg}
      </Text>
      {onRetry && (
        <TouchableOpacity style={styles.emptyCta} onPress={onRetry}>
          <Text style={styles.emptyCtaText}>{tr('RETRY')}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  skelSection: { marginTop: spacing.xl },
  skelRow: { flexDirection: 'row', paddingHorizontal: spacing.l },
  empty: {
    alignItems: 'center',
    paddingTop: spacing.xxxl,
    paddingHorizontal: spacing.xl,
    gap: spacing.s,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: sizes.xl,
    ...typography.title,
    marginTop: spacing.m,
  },
  emptyBody: {
    color: colors.textMuted,
    fontSize: sizes.m,
    textAlign: 'center',
    ...typography.body,
  },
  emptyCta: {
    marginTop: spacing.l,
    backgroundColor: colors.brand,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.m,
    borderRadius: radius.pill,
  },
  emptyCtaText: {
    color: colors.textInverse,
    fontSize: sizes.s,
    ...typography.eyebrow,
  },
});
