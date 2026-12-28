import { column, useRoomy, WIDE_COLUMN } from '@/theme/roomy';
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import {
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  Platform,
} from 'react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as WebBrowser from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useContentDetail } from '@/api/client';
import { useGate } from '@/api/gate';
import { Engagement } from '@/components/Engagement';
import { go, leave, requireSignIn, useLeaveIfDisabled } from '@/components/ui';
import { DownloadButton } from '@/downloads/DownloadButton';
import { ReplayButton } from '@/downloads/ReplayButton';
import { useTimeUp } from '@/api/access';
import { Credits } from '@/components/Credits';
import { Handoff } from '@/components/Handoff';
import { PlayDrawer } from '@/play/PlayDrawer';
import { useLocalUri } from '@/downloads/offline';
import { Badge } from '@/components/Badge';
import { ContextPanelView } from '@/components/ContextPanelView';
import { MatchStrip, PanelTabs, type Tab } from '@/components/PanelTabs';
import { ContainerSkeleton, ErrorState } from '@/components/States';
import { PlayerHost } from '@/player/PlayerHost';
import { CaptionPicker, type Caption } from '@/player/CaptionPicker';
import { useCues } from '@/player/captions';
import { DubPicker, type Dub } from '@/player/Dubbing';
import { LiveCaptions } from '@/player/LiveCaptions';
import { useProgressSaver } from '@/watch/progress';
import { useNextVideo } from '@/watch/upNext';
import { useAudience } from '@/watch/audience';
import { lockFor } from '@/components/access';
import { AdCard, EndPanel, SponsorLine } from '@/components/Placements';
import { Watched } from '@/analytics/attention';
import type { ImmersiveEvent } from '@/player/PlayerImmersive';
import { hasImmersive } from '@/player/resolvePlayer';
import { useSession, tierMeets } from '@/state/session';
import { track } from '@/analytics/tracker';
import { api } from '@/api/http';
import { startParty } from '@/watch/start';
import {
  accentForContent,
  colors,
  fmtDuration,
  fmtPrice,
  radius,
  sizes,
  spacing,
  typography,
} from '@/theme/tokens';
import type {
  AdSchedule,
  AdVideoSlot,
  BrandExperience,
  Commerce,
  ContentInfo,
  ContentItem,
  LiveChatPayload,
  PremiumUpsell,
  QualityTrack,
  RoomInfo,
} from '@/types/content';
import { tr } from '@/i18n/tr';

export default function DetailScreen() {
  const { moduleId, contentId, play } = useLocalSearchParams<{
    moduleId: string;
    contentId: string;
    play?: string;
  }>();

  const { data, isLoading, isError, error, refetch } = useContentDetail(
    moduleId,
    contentId,
  );

  useLeaveIfDisabled(error);

  // A fan room is a text chat, not a video: an old link or card lands in the room.
  const isRoom = data?.item?.contentType === 'room.fan';
  useEffect(() => { if (isRoom && data?.item) router.replace(`/fanroom/${encodeURIComponent(data.item.contentId ?? '')}` as never); }, [isRoom]);

  // Track screen view + impression
  useEffect(() => {
    if (data?.item) {
      track({
        type: 'content_impression',
        contentId: data.item.contentId,
        moduleId: data.item.moduleId,
      });
    }
  }, [data?.item]);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={column(WIDE_COLUMN)}><TopBar item={data?.item} /></View>
      {isLoading ? (
        <ContainerSkeleton />
      ) : isError && !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data?.item && isRoom ? (
        <ContainerSkeleton />
      ) : data?.item ? (
        <>
          <View style={{ flex: 1 }}><DetailBody key={data.item.contentId} data={data} refresh={() => refetch()} /></View>
          {data.item.contentId ? <PlayDrawer key={data.item.contentId} contentId={data.item.contentId} startOpen={play === '1'} /> : null}
        </>
      ) : (
        <ErrorState error={new Error('Content not found')} />
      )}
    </SafeAreaView>
  );
}

function TopBar({ item }: { item?: ContentItem }) {
  const { signedIn } = useSession();

  async function onShare() {
    if (!item?.contentId) return;
    const id = encodeURIComponent(item.contentId);
    track({ type: 'share', contentId: item.contentId, moduleId: item.moduleId });
    // Signed in, the server counts the share and gives the link.
    const counted = signedIn
      ? await api<{ shareUrl?: string }>(`/content/${id}/share`, { method: 'POST' }).catch(() => undefined)
      : undefined;
    const url = counted?.shareUrl ?? `https://immerzap.com/watch/${id}`;
    await Share.share(Platform.OS === 'ios' ? { url } : { message: url }).catch(() => undefined);
  }

  return (
    <View style={styles.topBar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr('Close')}
        style={styles.iconButton}
        onPress={() => {
          Haptics.selectionAsync().catch(() => undefined);
          leave();
        }}
      >
        <MaterialIcons name="close" size={24} color={colors.text} />
      </Pressable>
      <View style={{ flex: 1 }} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr('Share')}
        style={styles.iconButton}
        onPress={onShare}
      >
        <MaterialIcons name="share" size={22} color={colors.text} />
      </Pressable>
      {item?.contentId ? <Engagement contentId={item.contentId} moduleId={item.moduleId} /> : null}
    </View>
  );
}

const PANEL_FEATURE: Record<string, string> = { betting: 'betting', fantasy: 'fantasy', merch: 'shop' };

function DetailBody({
  data,
  refresh,
}: {
  data: NonNullable<ReturnType<typeof useContentDetail>['data']>;
  refresh: () => void;
}) {
  const item = data.item!;
  const info: ContentInfo = item.info ?? {};
  const session = useSession();
  const gate = useGate();

  const accent = accentForContent({
    isLive: info.isLive,
    is360: info.is360,
    canEnableAR: info.canEnableAR,
    badgeLabel: info.badgeLabel,
    badgeColor: info.badgeColor,
  });
  const duration = fmtDuration(info.durationSec);

  const tierLocked = !!info.isLocked && !tierMeets(session.tier, info.requiredTier);
  const hasUpsell = !!data.premiumUpsell?.enabled;

  // Quality selection: pick highest by default, allow override.
  const sortedQualities: QualityTrack[] = useMemo(
    () => [...(info.qualities ?? [])].sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0)),
    [info.qualities],
  );
  const [qualityIdx, setQualityIdx] = useState(0);
  const activeQuality = sortedQualities[qualityIdx];
  const remoteUri = activeQuality?.url || info.primaryUrl || '';
  const localUri = useLocalUri(item.contentId ?? '');
  const videoUri = localUri ?? remoteUri;
  // The server's own refusal of a paid video says more than the card's plan does.
  const refusal = lockFor(info.access ?? activeQuality?.access);
  const locked = tierLocked || !!refusal;
  // VOD mp4 only: no live streams, locked, DRM or protected (paid) content.
  const canDownload =
    !!item.contentId && !info.isLive && !locked && !info.isDrm && !info.access?.protected && !activeQuality?.access?.protected && /\.mp4(\?|$)/i.test(remoteUri);

  const timeUp = useTimeUp();

  // Caption selection
  const [caption, setCaption] = useState<Caption | null>(null);
  const cues = useCues(caption?.url);
  const [dub, setDub] = useState<Dub | null>(null);
  const [liveDub, setLiveDub] = useState(false);
  // A dub can only replace the sound of the flat player.
  const canDub = !info.isLive && !info.is360 && !info.is180;

  // Where the video is, saved so it can be continued later.
  const { resume } = useLocalSearchParams<{ resume?: string }>();
  const startAt = useRef(Number(resume) || 0);
  const keepProgress = useProgressSaver(item, !info.isLive);

  // Ad schedule
  const [adState, setAdState] = useState<{ kind: 'idle' | 'preroll' | 'content' | 'postroll' }>(
    { kind: 'idle' },
  );
  // How far into the advert on screen, for its skip button.
  const [adAt, setAdAt] = useState(0);
  useEffect(() => setAdAt(0), [adState.kind]);
  // For the pause advert and the end card.
  const [paused, setPaused] = useState(false);
  const [finished, setFinished] = useState(false);
  // Playback gate
  const [isPlaying, setIsPlaying] = useState(false);
  const upsellRef = useRef<React.ComponentRef<typeof View>>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const upsellYRef = useRef(0);
  // A drag on the 360° video looks around; it must not scroll the page too.
  const [dragging, setDragging] = useState(false);

  // Counted as watching only while the video itself is on screen, never an advert.
  const audience = useAudience(isPlaying && !timeUp && adState.kind === 'content' ? item.contentId : undefined);

  function showUpgrade() {
    if (refusal) {
      if (refusal.path) router.push(refusal.path as Href);
      return;
    }
    if (hasUpsell) scrollRef.current?.scrollTo({ y: upsellYRef.current, animated: true });
    else go('/account/plans');
  }

  // Signing in or changing plan changes what the server will hand over.
  const viewer = `${session.signedIn}:${session.tier}`;
  const seenAs = useRef(viewer);
  useEffect(() => {
    if (seenAs.current === viewer) return;
    seenAs.current = viewer;
    refresh();
  }, [viewer]);
  // Back from plans or passes: ask again.
  const refused = useRef(false);
  refused.current = !!refusal;
  useFocusEffect(useCallback(() => { if (refused.current) refresh(); }, []));

  const next = useNextVideo(item.moduleId, item.contentId, finished);

  // Opened from "continue watching": play straight away.
  useEffect(() => {
    if (resume && !locked) startPlayback();
  }, []);

  function startPlayback() {
    if (locked) {
      // Scroll to upsell instead of playing
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
      track({
        type: 'upsell_impression',
        contentId: item.contentId,
        meta: { reason: 'locked', requiredTier: info.requiredTier },
      });
      showUpgrade();
      return;
    }
    if (!videoUri && info.actionUrl) {
      WebBrowser.openBrowserAsync(info.actionUrl).catch(() => undefined);
      return;
    }
    if (!videoUri) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    track({
      type: 'video_start',
      contentId: item.contentId,
      moduleId: item.moduleId,
      meta: {
        bitrate: activeQuality?.bitrate,
        qualityLabel: activeQuality?.label,
        projection: info.projection,
        is360: info.is360,
        canEnableAR: info.canEnableAR,
      },
    });

    // The server decides who sees ads; a preroll it sends plays first.
    if (data.adSchedule?.enabled && data.adSchedule.preroll) {
      setAdState({ kind: 'preroll' });
    } else {
      setAdState({ kind: 'content' });
    }
    setIsPlaying(true);
    setFinished(false);
    setPaused(false);
  }

  function onPlayerEvent(e: ImmersiveEvent) {
    if (adState.kind === 'content') audience(e);
    if (adState.kind === 'content' && (e.kind === 'pause' || e.kind === 'play')) setPaused(e.kind === 'pause');
    else if (e.kind === 'progress') setAdAt(Math.floor(e.current));
    if (e.kind === 'progress' && adState.kind === 'content') {
      startAt.current = e.current;
      keepProgress(e.current, e.duration);
    }
    if (e.kind === 'ended' && adState.kind === 'content') startAt.current = 0;
    if (e.kind === 'quartile') {
      track({
        type: 'video_quartile',
        contentId: item.contentId,
        meta: { q: e.q, adState: adState.kind },
      });
    }
    if (e.kind === 'error') {
      // Ad failed to load (CORS, dead URL, etc.) — skip past it to content.
      // If content itself errors, bail out of playback entirely.
      if (adState.kind === 'preroll') {
        track({
          type: 'ad_abandon',
          contentId: item.contentId,
          meta: { slot: 'preroll', reason: 'load_error' },
        });
        setAdState({ kind: 'content' });
        return;
      }
      if (adState.kind === 'postroll') {
        track({
          type: 'ad_abandon',
          contentId: item.contentId,
          meta: { slot: 'postroll', reason: 'load_error' },
        });
        setAdState({ kind: 'idle' });
        setIsPlaying(false);
        return;
      }
      // Content error — give up
      setIsPlaying(false);
      setAdState({ kind: 'idle' });
      return;
    }
    if (e.kind === 'ended') {
      if (adState.kind === 'preroll') {
        // Preroll done → start content
        track({ type: 'ad_complete', contentId: item.contentId, meta: { slot: 'preroll' } });
        setAdState({ kind: 'content' });
      } else if (adState.kind === 'content') {
        track({ type: 'video_complete', contentId: item.contentId });
        if (data.adSchedule?.postroll) {
          setAdState({ kind: 'postroll' });
        } else {
          setAdState({ kind: 'idle' });
          setIsPlaying(false);
          setFinished(true);
        }
      } else if (adState.kind === 'postroll') {
        track({ type: 'ad_complete', contentId: item.contentId, meta: { slot: 'postroll' } });
        setAdState({ kind: 'idle' });
        setIsPlaying(false);
        setFinished(true);
      }
    }
    if (e.kind === 'enter_vr') {
      track({ type: 'immersive_enter', contentId: item.contentId });
    }
    if (e.kind === 'exit_vr') {
      track({ type: 'immersive_exit', contentId: item.contentId });
    }
    if (e.kind === 'hotspot') {
      track({
        type: 'content_click',
        contentId: item.contentId,
        meta: { source: 'hotspot', label: e.label, url: e.url },
      });
    }
  }

  function skipAd() {
    if (adState.kind !== 'preroll' && adState.kind !== 'postroll') return;
    track({ type: 'ad_skip', contentId: item.contentId, meta: { slot: adState.kind, atSec: adAt } });
    if (adState.kind === 'preroll') return setAdState({ kind: 'content' });
    setAdState({ kind: 'idle' });
    setIsPlaying(false);
    setFinished(true);
  }

  // The active video URI changes when ad is playing
  const activeVideoUri =
    adState.kind === 'preroll'
      ? data.adSchedule?.preroll?.videoUrl ?? videoUri
      : adState.kind === 'postroll'
        ? data.adSchedule?.postroll?.videoUrl ?? videoUri
        : videoUri;

  // Ads play flat; content respects projection
  const playerInfo: ContentInfo =
    adState.kind === 'preroll' || adState.kind === 'postroll'
      ? { ...info, projection: 'flat', is360: false, is180: false, canEnableAR: false }
      : info;

  const playing = !timeUp && isPlaying && !!activeVideoUri;
  const panels = (data.contextPanels ?? [])
    // TOGETHER above starts a real party, so there is no tab for it.
    .filter(p => (p.panelType ?? '').toLowerCase() !== 'watch_together')
    .filter(p => gate(PANEL_FEATURE[(p.panelType ?? '').toLowerCase()]))
    .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99));

  const about = (
    <>
      <View style={styles.metaBlock}>
        <View style={styles.metaRow}>
          {!!info.badgeLabel && (
            <Badge
              label={info.isLive ? 'LIVE' : info.badgeLabel}
              color={accent}
              size="md"
            />
          )}
          {info.canEnableAR && <Badge label={tr('AR')} color={colors.ar} size="md" />}
          {info.is360 && <Badge label="360°" color={colors.immersive} variant="soft" size="md" />}
          {!!duration && !info.isLive && <Text style={styles.metaPill}>{duration}</Text>}
          {!!info.contentRating && <Text style={styles.metaPill}>{info.contentRating}</Text>}
          {!!info.language && (
            <Text style={styles.metaPill}>{info.language.toUpperCase()}</Text>
          )}
          {info.viewCount != null && (
            <Text style={styles.metaPill}>{fmtViews(info.viewCount)} {tr('VIEWS')}</Text>
          )}
        </View>

        <Text style={styles.title}>{info.title ?? item.contentId}</Text>
        <Credits list={item.collaborations} badge={item.sponsorBadge} />

        {info.subtitle ? <Text style={styles.subtitle}>{info.subtitle}</Text> : null}

        {info.description && info.description.length > 0 ? (
          <Text style={styles.description}>{info.description}</Text>
        ) : null}

        {locked && <LockBanner requiredTier={info.requiredTier} reason={refusal?.message ?? info.lockReason} />}

        <ActionRow
          item={item}
          accent={accent}
          locked={locked}
          lockLabel={refusal?.label}
          onPlay={startPlayback}
          onUnlock={showUpgrade}
        />
        {canDownload && <DownloadButton id={item.contentId!} url={remoteUri} title={info.title} thumbnailUrl={info.thumbnailUrl} />}
        {!!item.contentId && session.signedIn && <ReplayButton contentId={item.contentId} title={info.title} thumbnailUrl={info.thumbnailUrl} />}
        {!!item.contentId && session.signedIn && !locked && (
          <Handoff
            what={() => ({ contentId: item.contentId, positionSeconds: info.isLive ? 0 : Math.floor(startAt.current), screenState: { moduleId: item.moduleId } })}
            note={info.isLive ? 'The headset opens the live stream.' : 'The headset picks up where you are.'}
          />
        )}
      </View>
      {/* Brand experiences */}
      {(data.brandExperiences ?? []).length > 0 && (
        <BrandExperiencesStrip
          experiences={data.brandExperiences ?? []}
          onClick={ex =>
            track({
              type: 'ad_click',
              contentId: item.contentId,
              trackingId: ex.trackingId,
              meta: { brand: ex.brandName, type: ex.type },
            })
          }
        />
      )}

      {/* Live chat / room CTA */}
      {data.liveChat?.enabled && <LiveChatCta chat={data.liveChat} contentId={item.contentId} />}
      {info.room && <RoomCta room={info.room} contentId={item.contentId} />}
    </>
  );

  const tabs: Tab[] = panels.map((panel, i) => ({
    id: `${panel.panelId}-${i}`,
    // The stats panel is named after the match, which is already above.
    label: (panel.panelType ?? '').toLowerCase() === 'stats' ? 'Stats' : panel.title || panel.panelType || 'More',
    content: () => (
      <Watched surface="panel" id={panel.panelId} contentId={item.contentId} title={panel.title}>
        <ContextPanelView panel={panel} bare />
      </Watched>
    ),
  }));
  // While the video plays, its description moves to a tab of its own.
  if (playing) tabs.push({ id: 'about', label: 'About', content: () => about });

  return (
    <View style={{ flex: 1 }}>
      {/* The score and the video stay put while the rest scrolls under them. */}
      {playing ? (
        <View style={column(WIDE_COLUMN)}>
          <MatchStrip title={info.title ?? ''} stats={panels.find(p => (p.panelType ?? '').toLowerCase() === 'stats')} />
          {(adState.kind === 'preroll' || adState.kind === 'postroll') && (
            <AdBanner slot={data.adSchedule?.[adState.kind]} at={adAt} onSkip={skipAd} />
          )}
          <Watched surface="content" id={adState.kind === 'content' ? item.contentId : undefined} contentId={item.contentId} title={info.title}>
          <PlayerHost
            key={adState.kind}
            info={playerInfo}
            uri={activeVideoUri}
            accent={accent}
            onEvent={onPlayerEvent}
            onTouching={setDragging}
            startAt={adState.kind === 'content' ? startAt.current : 0}
            captionUrl={adState.kind === 'content' ? caption?.url : undefined}
            dubUrl={adState.kind === 'content' && canDub ? dub?.url : undefined}
            muted={adState.kind === 'content' && liveDub}
          />
          </Watched>
        </View>
      ) : null}
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        scrollEnabled={!dragging}
        contentContainerStyle={[styles.scroll, column(WIDE_COLUMN)]}
        showsVerticalScrollIndicator={false}
      >
        {timeUp ? (
          <Text style={styles.description}>{tr('Today’s watch time is used up. It resets tomorrow, or a parent can change it under Safer play.')}</Text>
        ) : playing ? (
          <View>
          {adState.kind === 'content' && paused && data.pauseAd
            ? <AdCard ad={data.pauseAd} spot="pause" contentId={item.contentId} onClose={() => setPaused(false)} />
            : adState.kind === 'content' && data.bannerAd ? <AdCard ad={data.bannerAd} spot="companion" contentId={item.contentId} /> : null}
          {adState.kind === 'content' && data.sponsor ? <SponsorLine sponsor={data.sponsor} contentId={item.contentId} /> : null}
          </View>
        ) : finished && (data.endCard || next) ? (
          <EndPanel card={data.endCard} next={next} contentId={item.contentId} onReplay={startPlayback} />
        ) : (
          <PosterHero
            posterUrl={info.posterUrl || info.thumbnailUrl}
            accent={accent}
            onPlay={startPlayback}
            is360={info.is360}
            canEnableAR={info.canEnableAR}
            locked={locked}
          />
        )}

        {playing ? null : about}

        <PanelTabs tabs={tabs} accent={accent} />

        {/* Sound, captions and quality: below the tabs, so these stay in reach of the video. */}
        {playing ? (
          <View>
          {!!item.contentId && info.isLive && adState.kind === 'content' && (
            <LiveCaptions streamId={item.contentId} onDubbing={setLiveDub} />
          )}
          {!!item.contentId && canDub && adState.kind === 'content' && (
            <DubPicker contentId={item.contentId} active={dub} onChange={setDub} />
          )}
          {!!item.contentId && !info.isLive && adState.kind === 'content' && (
            <CaptionPicker
              contentId={item.contentId}
              listed={info.captionTracks}
              active={caption}
              onChange={setCaption}
              error={cues.error}
            />
          )}
          {sortedQualities.length > 1 && adState.kind === 'content' && (
            <QualityPicker
              tracks={sortedQualities}
              activeIdx={qualityIdx}
              onChange={setQualityIdx}
            />
          )}
          </View>
        ) : null}

      {/* Premium upsell */}
      {hasUpsell && gate('subscriptions') && (
        <View
          ref={upsellRef}
          onLayout={e => {
            upsellYRef.current = e.nativeEvent.layout.y;
          }}
        >
          <UpsellCard
            upsell={data.premiumUpsell!}
            contentId={item.contentId}
            highlighted={locked}
          />
        </View>
      )}

        <View style={{ height: 120 }} />
      </ScrollView>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Subcomponents
// ─────────────────────────────────────────────────────────────────────────────

function PosterHero({
  posterUrl,
  accent,
  onPlay,
  is360,
  canEnableAR,
  locked,
}: {
  posterUrl?: string;
  accent: string;
  onPlay: () => void;
  is360?: boolean;
  canEnableAR?: boolean;
  locked?: boolean;
}) {
  const { large } = useRoomy();
  const icon = locked ? 'lock' : canEnableAR ? 'view-in-ar' : is360 ? 'vrpano' : 'play-arrow';
  return (
    <Pressable
      onPress={onPlay}
      style={[styles.poster, large && { height: 460 }]}
      accessibilityRole="button"
      accessibilityLabel={locked ? 'Locked - unlock to watch' : 'Play'}
    >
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
        <MaterialIcons name={icon as any} size={36} color={colors.textInverse} />
      </View>
      <View style={styles.posterBadgeRow}>
        {is360 && (
          <View style={styles.posterBadge}>
            <Text style={[styles.posterBadgeText, { color: colors.immersive }]}>360°</Text>
          </View>
        )}
        {canEnableAR && (
          <View style={styles.posterBadge}>
            <Text style={[styles.posterBadgeText, { color: colors.ar }]}>{tr('AR READY')}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

function LockBanner({ requiredTier, reason }: { requiredTier?: string; reason?: string | null }) {
  return (
    <View style={styles.lockBanner}>
      <MaterialIcons name="lock" size={18} color={colors.locked} />
      <Text style={styles.lockText}>
        {reason ?? `Requires ${requiredTier ?? 'premium'}. Tap UNLOCK to upgrade.`}
      </Text>
    </View>
  );
}

function ActionRow({
  item,
  accent,
  locked,
  lockLabel,
  onPlay,
  onUnlock,
}: {
  item: ContentItem;
  accent: string;
  locked: boolean;
  lockLabel?: string;
  onPlay: () => void;
  onUnlock: () => void;
}) {
  const info: ContentInfo = item.info ?? {};
  const gate = useGate();
  const { signedIn, user } = useSession();
  const commerce: Commerce | undefined = info.commerce;
  const priceLabel = commerce?.priceLabel
    ?? fmtPrice(commerce?.salePrice ?? commerce?.price, commerce?.currency);

  return (
    <View style={styles.actionRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={locked ? lockLabel ?? 'Unlock' : 'Watch now'}
        style={[styles.primaryAction, { backgroundColor: locked ? colors.locked : accent }]}
        onPress={locked ? onUnlock : onPlay}
      >
        <MaterialIcons
          name={locked ? 'lock-open' : 'play-arrow'}
          size={22}
          color={colors.textInverse}
        />
        <Text style={styles.primaryActionText}>{locked ? lockLabel ?? 'UNLOCK' : 'WATCH NOW'}</Text>
      </Pressable>

      <View style={styles.secondaryActions}>
        {!locked && !!info.primaryUrl && gate('watch_rooms') && (
          <ActionChip
            icon="group"
            label={tr('TOGETHER')}
            sublabel="with friends"
            onPress={() => {
              if (!requireSignIn(signedIn)) return;
              startParty(item.contentId!, item.moduleId!, info.title ?? '', user?.displayName);
            }}
          />
        )}
        {info.canEnableAR && (
          <ActionChip
            icon="view-in-ar"
            label={tr('AR')}
            onPress={onPlay}
            sublabel={'200" screen'}
          />
        )}
        {(info.is360 || info.is180) && !info.canEnableAR && (
          <ActionChip icon="vrpano" label={tr('VR')} onPress={onPlay} sublabel="cardboard" />
        )}
        {!!commerce?.purchaseUrl && gate('shop') && (
          <ActionChip
            icon="shopping-cart"
            label={tr('BUY')}
            sublabel={
              commerce.inStock === false
                ? 'out of stock'
                : priceLabel ?? undefined
            }
            disabled={commerce.inStock === false}
            onPress={() => {
              track({
                type: 'purchase_intent',
                contentId: item.contentId,
                meta: { sku: commerce.sku, brand: commerce.brand },
              });
              WebBrowser.openBrowserAsync(commerce.purchaseUrl!).catch(() => undefined);
            }}
          />
        )}
      </View>
    </View>
  );
}

function ActionChip({
  icon,
  label,
  sublabel,
  onPress,
  disabled,
}: {
  icon: any;
  label: string;
  sublabel?: string;
  onPress?: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}${sublabel ? `, ${sublabel}` : ''}${disabled ? ', disabled' : ''}`}
      style={[styles.chip, disabled && { opacity: 0.45 }]}
      onPress={onPress}
      disabled={disabled}
    >
      <MaterialIcons name={icon} size={18} color={colors.text} />
      <View>
        <Text style={styles.chipLabel}>{label}</Text>
        {!!sublabel && <Text style={styles.chipTooltip}>{sublabel}</Text>}
      </View>
    </Pressable>
  );
}

function QualityPicker({
  tracks,
  activeIdx,
  onChange,
}: {
  tracks: QualityTrack[];
  activeIdx: number;
  onChange: (i: number) => void;
}) {
  return (
    <View style={styles.pickerRow}>
      <Text style={styles.pickerLabel}>{tr('QUALITY')}</Text>
      {tracks.map((t, i) => (
        <Pressable
          key={`${t.label}-${i}`}
          style={[styles.pickerChip, i === activeIdx && styles.pickerChipActive]}
          onPress={() => onChange(i)}
        >
          <Text
            style={[
              styles.pickerChipText,
              i === activeIdx && { color: colors.brand },
            ]}
          >
            {t.label ?? `${t.height ?? '?'}p`}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function AdBanner({ slot, at, onSkip }: { slot?: AdVideoSlot; at: number; onSkip: () => void }) {
  if (!slot) return null;
  const c = slot.creative;
  const wait = Math.max(0, Math.ceil((slot.skipAfterSec ?? 5) - at));
  return (
    <View style={styles.adBanner}>
      <MaterialIcons name="info-outline" size={14} color={colors.textInverse} />
      <Text style={styles.adBannerText}>
        {tr('AD ·')} {c?.advertiserName ?? 'Sponsor'}
        {slot.skippable && wait ? `  ·  skip in ${wait}s` : ''}
      </Text>
      {slot.skippable && !wait ? (
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Skip advert')} onPress={onSkip} hitSlop={12} style={styles.skip}>
          <Text style={styles.adBannerText}>{tr('SKIP AD ›')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function BrandExperiencesStrip({
  experiences,
  onClick,
}: {
  experiences: BrandExperience[];
  onClick: (ex: BrandExperience) => void;
}) {
  return (
    <View style={styles.brandStrip}>
      <Text style={styles.sectionEyebrow}>{tr('BRAND EXPERIENCES')}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: spacing.l, gap: spacing.m }}
      >
        {experiences.map((ex, i) => (
          <Pressable
            key={`${ex.brandName}-${i}`}
            style={[
              styles.brandCard,
              { borderColor: ex.accentColorHex ?? colors.border },
            ]}
            onPress={() => {
              onClick(ex);
              if (ex.ctaUrl) WebBrowser.openBrowserAsync(ex.ctaUrl).catch(() => undefined);
            }}
          >
            {ex.overlayImageUrl ? (
              <Image
                source={{ uri: ex.overlayImageUrl }}
                style={styles.brandImg}
                contentFit="cover"
              />
            ) : (
              <View style={[styles.brandImg, { backgroundColor: ex.accentColorHex ?? colors.surface }]} />
            )}
            <Text style={styles.brandName}>{ex.brandName}</Text>
            {!!ex.ctaLabel && (
              <Text style={[styles.brandCta, { color: ex.accentColorHex ?? colors.brand }]}>
                {ex.ctaLabel}
              </Text>
            )}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function LiveChatCta({ chat, contentId }: { chat: LiveChatPayload; contentId?: string }) {
  if (!chat.roomId) return null;
  return (
    <Pressable
      style={styles.liveCta}
      onPress={() => {
        track({ type: 'panel_open', contentId, meta: { panel: 'live_chat', provider: chat.provider } });
        go(`/chat/${encodeURIComponent(chat.roomId!)}`);
      }}
    >
      <MaterialIcons name="chat" size={20} color={colors.live} />
      <View style={{ flex: 1 }}>
        <Text style={styles.liveCtaTitle}>{tr('JOIN LIVE CHAT')}</Text>
        <Text style={styles.liveCtaSub}>
          {chat.currentViewers ? `${chat.currentViewers} watching` : 'Join the conversation'}
        </Text>
      </View>
      <MaterialIcons name="arrow-forward" size={20} color={colors.textMuted} />
    </Pressable>
  );
}

function RoomCta({ room, contentId }: { room: RoomInfo; contentId?: string }) {
  return (
    <Pressable
      style={styles.liveCta}
      onPress={() => {
        track({
          type: 'panel_open',
          contentId,
          meta: { panel: 'watch_together', roomId: room.roomId, shareCode: room.shareCode },
        });
        if (room.joinUrl) WebBrowser.openBrowserAsync(room.joinUrl).catch(() => undefined);
      }}
    >
      <MaterialIcons name="meeting-room" size={20} color={colors.brand} />
      <View style={{ flex: 1 }}>
        <Text style={styles.liveCtaTitle}>{tr('WATCH TOGETHER')}</Text>
        <Text style={styles.liveCtaSub}>
          {room.currentParticipants ?? 0}
          {room.maxParticipants ? ` / ${room.maxParticipants}` : ''}
          {room.hostName ? `${room.hostName}'s room` : 'this room'}
        </Text>
      </View>
      <MaterialIcons name="arrow-forward" size={20} color={colors.textMuted} />
    </Pressable>
  );
}

function UpsellCard({
  upsell,
  contentId,
  highlighted,
}: {
  upsell: PremiumUpsell;
  contentId?: string;
  highlighted: boolean;
}) {
  useEffect(() => {
    track({ type: 'upsell_impression', contentId, meta: { highlighted } });
  }, [contentId, highlighted]);

  const priceLabel = fmtPrice(upsell.monthlyPrice, upsell.currency ?? 'USD');

  return (
    <View
      style={[
        styles.upsell,
        highlighted && { borderColor: colors.brandHi, shadowColor: colors.brand },
      ]}
    >
      <Text style={styles.upsellEyebrow}>{tr('PREMIUM')}</Text>
      <Text style={styles.upsellTitle}>{upsell.title}</Text>
      {!!priceLabel && (
        <Text style={[styles.upsellTitle, { color: colors.brand, fontSize: sizes.l }]}>
          {priceLabel} / month
        </Text>
      )}
      <Text style={styles.upsellBody}>{upsell.bodyText}</Text>
      {(upsell.bulletPoints ?? []).slice(0, 4).map((b, i) => (
        <View key={i} style={styles.upsellBullet}>
          <MaterialIcons name="check" size={16} color={colors.brand} />
          <Text style={styles.upsellBulletText}>{b}</Text>
        </View>
      ))}
      <Pressable
        style={styles.upsellCta}
        onPress={() => {
          track({ type: 'upsell_click', contentId });
          // Plans are digital goods: bought through the app store, never a web page.
          go('/account/plans');
        }}
      >
        <Text style={styles.upsellCtaText}>{upsell.ctaLabel ?? 'START FREE TRIAL'}</Text>
      </Pressable>
      {!!upsell.dismissLabel && (
        <Pressable
          onPress={() =>
            track({ type: 'upsell_dismiss', contentId })
          }
        >
          <Text style={styles.upsellDismiss}>{upsell.dismissLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Utils
// ─────────────────────────────────────────────────────────────────────────────

function fmtViews(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

// ─────────────────────────────────────────────────────────────────────────────
//  Styles
// ─────────────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.void },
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
  scroll: { paddingBottom: spacing.xxxl },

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
  posterBadgeRow: {
    position: 'absolute',
    bottom: spacing.m,
    right: spacing.m,
    flexDirection: 'row',
    gap: spacing.s,
  },
  posterBadge: {
    backgroundColor: colors.scrim,
    paddingHorizontal: spacing.s,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  posterBadgeText: { fontSize: sizes.xs, ...typography.eyebrow },

  metaBlock: {
    paddingHorizontal: spacing.l,
    paddingTop: spacing.l,
    gap: spacing.s,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
    flexWrap: 'wrap',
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
  subtitle: { color: colors.textMuted, fontSize: sizes.m, ...typography.body },
  description: {
    color: colors.textMuted,
    fontSize: sizes.m,
    lineHeight: 22,
    marginTop: spacing.s,
    ...typography.body,
  },

  lockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
    backgroundColor: `${colors.locked}1A`,
    borderWidth: 1,
    borderColor: `${colors.locked}55`,
    paddingHorizontal: spacing.m,
    paddingVertical: spacing.s,
    borderRadius: radius.md,
    marginTop: spacing.s,
  },
  lockText: { color: colors.text, fontSize: sizes.s, flex: 1 },

  actionRow: { marginTop: spacing.l, gap: spacing.m },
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
  secondaryActions: { flexDirection: 'row', gap: spacing.s, flexWrap: 'wrap' },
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
    minWidth: '30%',
    justifyContent: 'center',
  },
  chipLabel: { color: colors.text, fontSize: sizes.s, ...typography.eyebrow },
  chipTooltip: { color: colors.textDim, fontSize: 9, ...typography.eyebrow },

  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
    paddingHorizontal: spacing.l,
    marginTop: spacing.m,
    flexWrap: 'wrap',
  },
  pickerLabel: {
    color: colors.textDim,
    fontSize: sizes.xs,
    ...typography.eyebrow,
  },
  pickerChip: {
    paddingHorizontal: spacing.m,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pickerChipActive: { borderColor: colors.brand, backgroundColor: `${colors.brand}1A` },
  pickerChipText: {
    color: colors.textMuted,
    fontSize: sizes.xs,
    ...typography.eyebrow,
  },

  adBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
    backgroundColor: colors.brand,
    paddingHorizontal: spacing.m,
    paddingVertical: 6,
    marginHorizontal: spacing.l,
    borderTopLeftRadius: radius.md,
    borderTopRightRadius: radius.md,
  },
  skip: { marginLeft: 'auto' },
  adBannerText: { color: colors.textInverse, fontSize: sizes.xs, ...typography.eyebrow },

  brandStrip: { marginTop: spacing.xl },
  brandCard: {
    width: 180,
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    padding: spacing.m,
    gap: spacing.xs,
  },
  brandImg: { width: '100%', height: 100, borderRadius: radius.sm },
  brandName: {
    color: colors.text,
    fontSize: sizes.m,
    ...typography.bodyStrong,
    marginTop: spacing.s,
  },
  brandCta: { fontSize: sizes.xs, ...typography.eyebrow },

  liveCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.m,
    marginHorizontal: spacing.l,
    marginTop: spacing.l,
    paddingHorizontal: spacing.m,
    paddingVertical: spacing.m,
    borderRadius: radius.md,
    backgroundColor: colors.ink,
    borderWidth: 1,
    borderColor: colors.border,
  },
  liveCtaTitle: { color: colors.text, fontSize: sizes.s, ...typography.eyebrow },
  liveCtaSub: { color: colors.textMuted, fontSize: sizes.s },

  sectionEyebrow: {
    color: colors.textDim,
    fontSize: sizes.xs,
    ...typography.eyebrow,
    paddingHorizontal: spacing.l,
    marginBottom: spacing.m,
  },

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
  upsellEyebrow: { color: colors.brand, fontSize: sizes.xs, ...typography.eyebrow },
  upsellTitle: { color: colors.text, fontSize: sizes.xl, ...typography.title },
  upsellBody: {
    color: colors.textMuted,
    fontSize: sizes.s,
    ...typography.body,
    marginBottom: spacing.s,
  },
  upsellBullet: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  upsellBulletText: { color: colors.text, fontSize: sizes.s },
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
  upsellDismiss: {
    color: colors.textDim,
    textAlign: 'center',
    marginTop: spacing.s,
    fontSize: sizes.s,
  },
});