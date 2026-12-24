import { useRoomy } from '@/theme/roomy';
import { useCallback, useEffect, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { api, useContainer } from '@/api/client';
import { FeaturedHero } from '@/components/FeaturedHero';
import { Credits } from '@/components/Credits';
import { useLayout } from '@/api/client';
import { Image } from 'expo-image';
import { ModuleRow } from '@/components/ModuleRow';
import { isPanel, Panels } from '@/components/Panels';
import { ConsentBanner } from '@/components/ConsentBanner';
import { FeatureCards } from '@/components/FeatureCards';
import { ContinueWatching } from '@/components/ContinueWatching';
import { BetHub, hasBetting } from './BetHub';
import { go } from '@/components/ui';
import { isWeb, WebFooter } from '@/web/nav';
import { Seo } from '@/web/Seo';
import pages from '@/web/pages.json';
import {
  ContainerSkeleton,
  EmptyState,
  ErrorState,
} from '@/components/States';
import { colors, sizes, spacing, typography } from '@/theme/tokens';
import { track } from '@/analytics/tracker';
import type { ContainerModule, ContainerResponse } from '@/types/content';

interface ContainerScreenProps {
  containerId: string;
  title: string;
}

// Floating tab bar height + safe area. Increased from 40 to ensure last row clears
// the absolute-positioned BlurView tab bar (78px) on every device.
const BOTTOM_INSET = isWeb ? 0 : 120;
// Which web page each tab is, for its title and description.
const PAGE: Record<string, keyof typeof pages> = {
  container_home: '/', container_live: '/live', container_social: '/social',
  container_bet: '/bet', container_play: '/play', container_shop: '/shop',
};

/** A shelf marked "center" goes to the middle of the others. */
export function centred(modules: ContainerModule[]): ContainerModule[] {
  const at = modules.findIndex(m => m.position === 'center');
  if (at < 0) return modules;
  const others = modules.filter((_, i) => i !== at);
  const middle = Math.floor(others.length / 2);
  return [...others.slice(0, middle), modules[at]!, ...others.slice(middle)];
}

export function ContainerScreen({ containerId, title }: ContainerScreenProps) {
  const { gutter } = useRoomy();
  const { data, isLoading, isError, error, refetch, isRefetching } =
    useContainer(containerId);

  // Pagination — append modules from nextPageUrl as user reaches near-bottom.
  const [paged, setPaged] = useState<ContainerModule[]>([]);
  const [nextUrl, setNextUrl] = useState<string | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);

  // Reset paged state when container or fetched data changes
  useEffect(() => {
    setPaged([]);
    setNextUrl(data?.nextPageUrl);
  }, [containerId, data]);

  useEffect(() => {
    track({ type: 'screen_view', meta: { containerId, title } });
  }, [containerId, title]);

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  async function loadMore() {
    if (!nextUrl || loadingMore) return;
    setLoadingMore(true);
    try {
      const next: ContainerResponse = await api.getContainerByUrl(nextUrl);
      setPaged(p => p.concat(next.modules ?? []));
      setNextUrl(next.nextPageUrl);
    } catch {
      // swallow; next pull-to-refresh resets
    } finally {
      setLoadingMore(false);
    }
  }

  function onScroll(e: any) {
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    const distanceFromEnd =
      contentSize.height - (layoutMeasurement.height + contentOffset.y);
    if (distanceFromEnd < 600) loadMore();
  }

  const { data: layout } = useLayout();
  const brand = layout?.branding?.branding;
  const combinedModules: ContainerModule[] =
    centred(data?.modules ?? []).concat(paged);
  const layoutHint = (data?.containerScope ?? '').toLowerCase();
  // layoutHint controls whether featured tile renders. Schema "Grid" = no featured.
  const showFeatured = !!data?.featured && !layoutHint.includes('grid_only');

  return (
    <SafeAreaView style={[styles.root, brand?.backgroundColorHex ? { backgroundColor: brand.backgroundColorHex } : null]} edges={['top']}>
      <StatusBar style="light" />
      {PAGE[containerId] ? <Seo title={pages[PAGE[containerId]]![0]!} description={pages[PAGE[containerId]]![1]} /> : null}

      <View style={[styles.header, { paddingHorizontal: gutter }, isWeb && styles.page]}>
        {brand?.logoUrl ? <Image source={{ uri: brand.logoUrl }} style={styles.logo} contentFit="contain" /> : null}
        <View style={{ flex: 1, gap: 2 }}>
          {isWeb ? null : (
            <Text style={[styles.eyebrow, brand?.accentColorHex ? { color: brand.accentColorHex } : null]}>
              {(brand?.appName ?? 'Immerzap').toUpperCase()}
            </Text>
          )}
          <Text style={styles.title}>{title}</Text>
          <Credits list={layout?.collaborations} />
        </View>
        {/* The website header has these. */}
        {isWeb ? null : (
          <>
            <Pressable accessibilityRole="button" accessibilityLabel="Search" hitSlop={8} style={{ marginRight: spacing.m }} onPress={() => go('/search')}>
              <MaterialIcons name="search" size={30} color={colors.text} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Account" hitSlop={8} onPress={() => go('/account')}>
              <MaterialIcons name="account-circle" size={32} color={colors.text} />
            </Pressable>
          </>
        )}
      </View>

      {isLoading ? (
        <ContainerSkeleton />
      ) : isError && !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scroll, isWeb && styles.page]}
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={400}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={onRefresh}
              tintColor={colors.brand}
            />
          }
        >
          {containerId === 'container_home' ? <ConsentBanner /> : null}
          <FeatureCards containerId={containerId} />
          {/* The server sends this row itself once it can; do not draw it twice. */}
          {containerId === 'container_home' && !data?.modules?.some(m => m.moduleId === 'continue_watching')
            ? <ContinueWatching /> : null}

          {showFeatured && data?.featured && <FeaturedHero item={data.featured} size={data.featuredDisplay?.cardSize} />}

          {combinedModules.length === 0 && (
            <EmptyState
              title={data?.emptyMessage ?? 'Nothing here yet'}
              body="Pull down to refresh, or try another tab."
            />
          )}

          {hasBetting(combinedModules) ? (
            <BetHub modules={combinedModules} notice={combinedModules.flatMap(m => m.items ?? []).find(i => i.info?.betting?.simulated)?.info?.betting?.chipsNotice} panels={data?.panels} />
          ) : (
            <>
              <Panels panels={combinedModules.filter(isPanel)} />
              {combinedModules.filter(mod => !isPanel(mod)).map((mod, i) => (
                <ModuleRow key={`${mod.moduleId}-${i}`} module={mod} />
              ))}
            </>
          )}

          {loadingMore && (
            <View style={styles.loadingMore}>
              <Text style={styles.loadingMoreText}>Loading more…</Text>
            </View>
          )}

          <View style={{ height: BOTTOM_INSET }} />
          <WebFooter />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.void },
  header: {
    paddingHorizontal: spacing.l,
    paddingTop: spacing.s,
    paddingBottom: spacing.m,
    flexDirection: 'row',
    alignItems: 'center',
  },
  eyebrow: {
    color: colors.brand,
    fontSize: sizes.xs,
    ...typography.eyebrow,
  },
  logo: { width: 32, height: 32, marginRight: spacing.s },
  title: {
    color: colors.text,
    fontSize: sizes.display,
    ...typography.display,
  },
  scroll: { paddingBottom: spacing.xl },
  page: { width: '100%', maxWidth: 1400, alignSelf: 'center' },
  loadingMore: {
    paddingVertical: spacing.l,
    alignItems: 'center',
  },
  loadingMoreText: {
    color: colors.textMuted,
    fontSize: sizes.s,
    ...typography.eyebrow,
  },
});
