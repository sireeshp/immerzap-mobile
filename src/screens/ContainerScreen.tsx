import { useRoomy } from '@/theme/roomy';
import { OfferSlot } from '@/offers/OfferSlot';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  FlatList,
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
import { ModuleRow, moduleParts } from '@/components/ModuleRow';
import { HeaderActions } from '@/components/HeaderActions';
import { Shelf } from './Shelves';
import { isPanel, panelParts } from '@/components/Panels';
import { ConsentBanner } from '@/components/ConsentBanner';
import { ContinueWatching } from '@/components/ContinueWatching';
import { MyPlayShelf } from '@/match/Play';
import { BetHub, hasBetting } from './BetHub';
import { Chip, go } from '@/components/ui';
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
import { tr } from '@/i18n/tr';
import { useChannel } from '@/api/realtime';
import { ResumeGame } from '@/shows/resume';
import { LiveActions } from '@/live/LiveActions';

interface ContainerScreenProps {
  containerId: string;
  title: string;
  /** The screen around this one draws the title row itself (Home does, so the plan banner and the tabs can sit under it). */
  bare?: boolean;
}

// Floating tab bar height + safe area. Increased from 40 to ensure last row clears
// the absolute-positioned BlurView tab bar (78px) on every device.
const BOTTOM_INSET = isWeb ? 0 : 120;
// Which web page each tab is, for its title and description.
const PAGE: Record<string, keyof typeof pages> = {
  container_home: '/', container_live: '/live', container_social: '/social',
  container_bet: '/predict', container_predict: '/predict', container_play: '/play', container_shop: '/shop',
};

/** A shelf marked "center" goes to the middle of the others. */
export function centred(modules: ContainerModule[]): ContainerModule[] {
  const at = modules.findIndex(m => m.position === 'center');
  if (at < 0) return modules;
  const others = modules.filter((_, i) => i !== at);
  const middle = Math.floor(others.length / 2);
  return [...others.slice(0, middle), modules[at]!, ...others.slice(middle)];
}

export function ContainerScreen({ containerId, title, bare }: ContainerScreenProps) {
  const roomy = useRoomy();
  const { gutter } = roomy;
  const [openPanel, setOpenPanel] = useState<string>();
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

  // Home is kept, not polled: the server says when it changed. Guests have no socket, so they ask now and then.
  const home = containerId === 'container_home';
  const listening = useChannel(home ? 'lobby:sports' : undefined, f => {
    if (f.type === 'home.changed') refetch();
  });
  useEffect(() => {
    if (!home || listening) return;
    const t = setInterval(() => refetch(), 180_000);
    return () => clearInterval(t);
  }, [home, listening, refetch]);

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

  const { data: layout } = useLayout();
  const brand = layout?.branding?.branding;
  // "Top matches" now arrives beside the modules; an older server still sends it as one of them.
  const top = data?.featuredMatches?.items?.length && !data.modules?.some(m => m.moduleId === 'top_matches') ? [data.featuredMatches] : [];
  // Videos are browsed, not swiped: every shelf there is a wrapping grid, even where the server says row.
  const asGrid = (m: ContainerModule): ContainerModule => (containerId === 'container_vod' && m.display?.style !== 'grid' ? { ...m, display: { ...m.display, style: 'grid' } } : m);
  const combinedModules: ContainerModule[] =
    top.concat(centred(data?.modules ?? []), paged).map(asGrid);
  // Home is a screen of its own: its shelves in the server's order, not the Predict list.
  const shelves = data?.layout === 'shelves';
  const betting = !shelves && hasBetting(combinedModules);
  // Every module is a tab along the top; only the open one is listed below.
  const tabs = betting || shelves ? [] : (data?.modules ?? []).concat(paged).map(asGrid).filter(m => (m.items?.length ?? 0) > 0);
  const current = tabs.find(m => m.moduleId === openPanel) ?? tabs[0];
  const tabName = (m: ContainerModule) => m.title || m.moduleId || 'More';
  // Each row is one slice of a shelf, so the list below can leave out the ones far from the screen.
  const homeShelves = containerId === 'container_home' && shelves && !data?.modules?.some(m => m.moduleId === 'continue_watching');
  const shelfRows = shelves ? combinedModules.filter(m => (m.items?.length ?? 0) > 0).map(m => ({ key: m.moduleId ?? m.title ?? 'shelf', node: <Shelf module={m} /> })) : [];
  if (homeShelves) {
    // Continue sits right after the Live matches shelf (or after the live hero, or first, when those are not there).
    const at = shelfRows.findIndex(r => r.key === 'home_live');
    const hero = shelfRows.findIndex(r => r.key === 'home_hero');
    shelfRows.splice((at >= 0 ? at : hero >= 0 ? hero : 0) + 1, 0, { key: 'continue', node: <ContinueWatching /> });
  }
  const rows: { key: string; node: ReactNode }[] = shelves
    ? shelfRows
    : betting
    ? [{ key: 'bet', node: <BetHub modules={combinedModules} notice={combinedModules.flatMap(m => m.items ?? []).find(i => i.info?.betting?.simulated)?.info?.betting?.chipsNotice} panels={data?.panels} /> }]
    : current
      ? (isPanel(current) ? panelParts(current, roomy) : moduleParts(current, roomy)).map(x => ({ key: `${current.moduleId}-${x.key}`, node: <ModuleRow module={x.module} part={x.part} /> }))
      : [];
  const layoutHint = (data?.containerScope ?? '').toLowerCase();
  // layoutHint controls whether featured tile renders. Schema "Grid" = no featured.
  const showFeatured = !!data?.featured && !layoutHint.includes('grid_only');
  // With tabs, the featured item belongs to the tab that lists it (F1 under Motorsports), not to every tab.
  const featuredHere = tabs.length <= 1 || !!current?.items?.some(i => i.contentId === data?.featured?.contentId);

  return (
    <SafeAreaView style={[styles.root, brand?.backgroundColorHex ? { backgroundColor: brand.backgroundColorHex } : null]} edges={bare ? [] : ['top']}>
      <StatusBar style="light" />
      {PAGE[containerId] ? <Seo title={pages[PAGE[containerId]]![0]!} description={pages[PAGE[containerId]]![1]} /> : null}

      {bare ? null : <View style={[styles.header, { paddingHorizontal: gutter }, isWeb && styles.page]}>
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
            <HeaderActions />
          </>
        )}
      </View>}

      {containerId === 'container_home' ? <View style={isWeb && styles.page}><ConsentBanner /></View> : null}
      <View style={[{ paddingHorizontal: gutter, paddingBottom: spacing.s }, isWeb && styles.page]}><OfferSlot surface={containerId.replace('container_', '').replace('bet', 'predict')} /></View>
      {containerId === 'container_play' ? <View style={[{ paddingHorizontal: gutter, paddingBottom: spacing.s }, isWeb && styles.page]}><ResumeGame /></View> : null}
      {['container_live', 'container_predict', 'container_bet', 'container_play'].includes(containerId) ? <View style={[{ paddingHorizontal: gutter, paddingBottom: spacing.s }, isWeb && styles.page]}><LiveActions /></View> : null}

      {tabs.length > 1 && current ? (
        <View style={isWeb && styles.page}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.tabs, { paddingHorizontal: gutter }]}>
            {tabs.map(m => <Chip key={m.moduleId} label={tabName(m)} on={m === current} onPress={() => setOpenPanel(m.moduleId)} />)}
          </ScrollView>
        </View>
      ) : null}

      {isLoading ? (
        <ContainerSkeleton />
      ) : isError && !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <FlatList
          key={current?.moduleId}
          data={rows}
          keyExtractor={r => r.key}
          renderItem={({ item }) => item.node}
          contentContainerStyle={[styles.scroll, isWeb && styles.page]}
          showsVerticalScrollIndicator={false}
          // Only the rows near the screen are drawn; the rest are made as you scroll to them.
          initialNumToRender={4}
          maxToRenderPerBatch={4}
          windowSize={3}
          removeClippedSubviews={!isWeb}
          onEndReached={loadMore}
          onEndReachedThreshold={1.5}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={onRefresh}
              tintColor={colors.brand}
            />
          }
          ListHeaderComponent={
            <>
              {/* Everything you have going on, across sports, at the top of Play. It scrolls with the list: above it, it took the whole phone screen. */}
              {containerId === 'container_play' ? <View style={[{ paddingHorizontal: gutter, paddingBottom: spacing.s }, isWeb && styles.page]}><MyPlayShelf /></View> : null}
              {/* The server sends this row itself once it can; do not draw it twice. */}
              {containerId === 'container_home' && !shelves && !data?.modules?.some(m => m.moduleId === 'continue_watching')
                ? <ContinueWatching /> : null}
              {showFeatured && data?.featured && featuredHere && <FeaturedHero item={data.featured} size={data.featuredDisplay?.cardSize} />}
              {combinedModules.length === 0 && (
                <EmptyState
                  title={data?.emptyMessage ?? 'Nothing here yet'}
                  body="Pull down to refresh, or try another tab."
                />
              )}
            </>
          }
          ListFooterComponent={
            <>
              {loadingMore && (
                <View style={styles.loadingMore}>
                  <Text style={styles.loadingMoreText}>{tr('Loading more…')}</Text>
                </View>
              )}
              <View style={{ height: BOTTOM_INSET }} />
              <WebFooter />
            </>
          }
        />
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
  tabs: { gap: spacing.s, paddingBottom: spacing.s },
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
