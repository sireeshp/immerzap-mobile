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
        Animated.timing(shimmer, {
          toValue: 1,
          duration: 1200,
          useNativeDriver: true,
        }),
        Animated.timing(shimmer, {
          toValue: 0,
          duration: 1200,
          useNativeDriver: true,
        }),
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

/** Skeleton for a horizontal module row. */
export function ModuleRowSkeleton() {
  return (
    <View style={styles.skelSection}>
      <SkeletonBlock width={140} height={20} style={{ marginBottom: spacing.m, marginLeft: spacing.l }} />
      <View style={styles.skelRow}>
        {[0, 1, 2].map(i => (
          <SkeletonBlock key={i} width={180} height={140} style={{ marginRight: spacing.m }} />
        ))}
      </View>
    </View>
  );
}

/** Container-loading screen scaffold. */
export function ContainerSkeleton() {
  return (
    <View style={{ paddingTop: spacing.l }}>
      <SkeletonBlock
        width="92%"
        height={380}
        style={{ alignSelf: 'center', marginBottom: spacing.l }}
      />
      <ModuleRowSkeleton />
      <ModuleRowSkeleton />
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
      <Text style={styles.emptyTitle}>Couldn't load</Text>
      <Text style={styles.emptyBody} numberOfLines={3}>
        {msg}
      </Text>
      {onRetry && (
        <TouchableOpacity style={styles.emptyCta} onPress={onRetry}>
          <Text style={styles.emptyCtaText}>RETRY</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  skelSection: {
    marginTop: spacing.xl,
  },
  skelRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.l,
  },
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
