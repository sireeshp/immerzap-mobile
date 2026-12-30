/**
 * TypeScript mirrors of content_schemas.py / Immerzap AppModels.cs.
 *
 * Permissive on purpose: every field is optional and we keep [key: string]: any
 * on the open containers so unknown server keys don't blow up the client.
 */

// ─────────────────────────────────────────────────────────────────────────────
//  PRIMITIVES
// ─────────────────────────────────────────────────────────────────────────────

export interface Vec3 {
  x?: number;
  y?: number;
  z?: number;
}

export interface SpawnPoint {
  x?: number;
  y?: number;
  z?: number;
  yaw?: number;
}

export interface Skybox {
  primaryUrl?: string;
  format?: string;
  fallbackUrls?: string[];
}

// ─────────────────────────────────────────────────────────────────────────────
//  ENVIRONMENT
// ─────────────────────────────────────────────────────────────────────────────

export interface Environment {
  environmentId?: string;
  type?: string;
  name?: string;
  format?: string;
  intensity?: number;
  rotationY?: number;
  thumbnailUrl?: string;
  primaryUrl?: string;
  skybox?: Skybox;
  [key: string]: any;
}

export interface DefaultEnvironment {
  environmentId?: string;
  format?: string;
  environmentLoadUrl?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
//  APP LAYOUT
// ─────────────────────────────────────────────────────────────────────────────

export interface NavItem {
  itemId?: string;
  label?: string;
  iconName?: string;
  containerId?: string;
  containerDataUrl?: string;
  badgeCount?: string | number | null;
  isHighlighted?: boolean;
  action?: string;
}

export interface NavigationSchema {
  dockType?: string;
  items?: NavItem[];
}

export interface ContainerRef {
  containerId?: string;
  title?: string;
  layoutHint?: string;
  dataUrl?: string;
  environmentId?: string;
  environmentLoadUrl?: string;
  format?: string;
}

export interface AppLayout {
  features?: Record<string, boolean>;
  layoutId?: string;
  schemaVersion?: string;
  userId?: string;
  userRegion?: string;
  userTier?: string;
  userAgeVerified?: number;
  navigation?: NavigationSchema;
  containers?: ContainerRef[];
  defaultEnvironment?: DefaultEnvironment;
  environments?: Environment[];
  collaborations?: Collaboration[];
  /** White label: a partner's own name and colours. */
  branding?: { slug: string; name: string; branding?: Branding } | null;
}

// ─────────────────────────────────────────────────────────────────────────────
//  SHARED SUB-OBJECTS
// ─────────────────────────────────────────────────────────────────────────────

export interface VideoAccess {
  locked?: boolean;
  /** Paid video: may be watched, not saved to the device. */
  protected?: boolean;
  reason?: 'sign_in' | 'plan' | 'pass' | 'unavailable';
  plan?: string;
  eventId?: string;
}

export interface QualityTrack {
  label?: string;
  url?: string;
  access?: VideoAccess;
  bitrate?: number;
  width?: number;
  height?: number;
}

export interface CaptionTrack {
  lang?: string;
  label?: string;
  url?: string;
  format?: string; // 'vtt' | 'srt'
}

export interface LiveFeed {
  feedId?: string;
  label?: string;
  url?: string;
  quality?: string;
  lang?: string;
  isDefault?: boolean;
}

export interface Team {
  teamId?: string;
  name?: string;
  shortName?: string;
  logoUrl?: string;
  avatarUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  score?: string;
  isHome?: boolean;
}

export interface StatEntry {
  label?: string;
  value?: string;
}

export interface Variant {
  variantId?: string;
  sku?: string;
  size?: string;
  color?: string;
  name?: string;
  retailPrice?: string;
  salePrice?: number;
  currency?: string;
  purchaseUrl?: string;
  available?: boolean;
  stockCount?: number;
}

export interface Commerce {
  price?: number;
  salePrice?: number;
  currency?: string;
  purchaseUrl?: string;
  checkoutType?: string;
  inStock?: boolean;
  stockCount?: number;
  sku?: string;
  brand?: string;
  teamId?: string;
  artistId?: string;
  badge?: string;
  imageUrls?: string[];
  variants?: Variant[];
  priceLabel?: string;
  variantCount?: number;
}

export interface RoomInfo {
  roomId?: string;
  shareCode?: string;
  hostName?: string;
  joinUrl?: string;
  shareUrl?: string;
  maxParticipants?: number;
  currentParticipants?: number;
  isPublic?: boolean;
  supportsVideo?: boolean;
  supportsAudio?: boolean;
  supportsChat?: boolean;
  supportsReactions?: boolean;
}

export interface ThirdParty {
  provider?: string;
  feedUrl?: string;
  webViewUrl?: string;
  uiComponent?: string;
  refreshSecs?: number;
  affiliateCode?: string;
}

export interface BettingMarket {
  marketId?: string;
  marketType?: string;
  label?: string;
  odds?: string;
  oddsFormat?: string;
  actionUrl?: string;
  isSuspended?: boolean;
  /** Present when the server takes the bet itself (play chips). */
  selectionId?: string;
  decimalOdds?: number;
}

export interface BettingPayload {
  enabled?: boolean;
  refreshSec?: number;
  provider?: string;
  match?: string;
  sport?: string;
  webViewUrl?: string;
  useNativeUi?: boolean;
  /** Play chips: no cash value. */
  simulated?: boolean;
  /** Changes every time a simulated match loops, so read it from the current card. */
  matchId?: string;
  defaultMode?: 'bet' | 'predict';
  rewardPoints?: number;
  chipsNotice?: string;
  league?: string;
  isLive?: boolean;
  /** live, pre or finished. */
  status?: string;
  score?: string;
  clock?: string;
  startsInSeconds?: number;
  startTime?: string;
  overdueSec?: number;
  affiliateCode?: string;
  footer?: string;
  trackingId?: string;
  markets?: BettingMarket[];
  /** v2 universal match card. */
  lifecycle?: string;
  matchPlayUrl?: string;
  together?: { aiRooms?: { roomId: string; name?: string; members?: number }[]; playUrl?: string };
  teams?: { teamId?: string; name: string; shortName?: string; logoUrl?: string | null; flagUrl?: string | null; color?: string; score?: string; overs?: string; isBatting?: boolean }[];
  summary?: string;
  videoAvailable?: boolean;
  statisticsAvailable?: boolean;
  aiAvailable?: boolean;
  openSelectionCount?: number;
  stale?: boolean;
  matchExperienceUrl?: string;
  action?: { type?: string; screenId?: string; matchId?: string };
}

export interface ScoreLine {
  home?: string;
  away?: string;
  homeScore?: number;
  awayScore?: number;
  period?: string;
  clock?: string;
  isLive?: boolean;
}

export interface StatsPayload {
  enabled?: boolean;
  refreshSec?: number;
  provider?: string;
  matchId?: string;
  sport?: string;
  scoreline?: ScoreLine;
  teamStats?: any[];
}

export interface Hotspot {
  yaw?: number;
  pitch?: number;
  label?: string;
  actionUrl?: string;
}

export interface CubeFace {
  face?: string; // 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz'
  url?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
//  CONTENT INFO / ITEM / MODULE
// ─────────────────────────────────────────────────────────────────────────────

export type ArMode = 'giant_screen' | 'palm' | 'table' | 'drop';
export type Projection =
  | 'flat'
  | 'equirectangular'
  | 'equirect360'
  | 'equirect180'
  | 'cubemap'
  | 'stereo_tb'
  | 'stereo_sbs';

export interface ContentInfo {
  watchNow?: WatchNow;
  // Display
  title?: string;
  subtitle?: string;
  description?: string;
  thumbnailUrl?: string;
  posterUrl?: string;
  badgeLabel?: string;
  /** Why the server put this match at the top for this viewer (AI-picked top matches). */
  featured?: { rank?: number; countries?: string[]; reason?: string };
  badgeColor?: string;
  /** The match start, ISO UTC; draw it in the viewer's zone. */
  scheduledStart?: string;
  startUtc?: string;

  detailId?: string;
  primaryUrl?: string;
  actionUrl?: string;
  /** Sent beside an emptied video address: this viewer may not watch, and why. */
  access?: VideoAccess;

  // Flags
  isLive?: boolean;
  is360?: boolean;
  is180?: boolean;
  isSpatial?: boolean;
  isScene?: boolean;
  isEnvironment?: boolean;
  isLocked?: boolean;
  lockReason?: string | null;
  requiredTier?: string;

  // Immersive / AR
  canEnableAR?: boolean;
  arDefaultMode?: ArMode;
  arAnchorHint?: 'wall' | 'floor' | 'table' | 'hand' | 'auto';
  arScreenSizeInches?: number;

  // Metadata
  viewCount?: number;
  durationSec?: number;
  contentRating?: string;
  reviewScore?: number;
  language?: string;
  liveViewers?: string | number;

  // Sports
  sport?: string;
  league?: string;
  teams?: Team[];

  // Video
  projection?: Projection | string;
  qualityProfile?: string;
  qualities?: QualityTrack[];
  captionTracks?: CaptionTrack[];
  feeds?: LiveFeed[];
  stereo?: boolean;
  cubeFaces?: CubeFace[];
  hotspots?: Hotspot[];
  isDrm?: boolean;
  liveTranslationEnabled?: boolean;
  availableLanguages?: string[];

  // Embedded payloads
  commerce?: Commerce;
  betting?: BettingPayload;
  stats?: StatsPayload;
  room?: RoomInfo;
  thirdParty?: ThirdParty;

  [key: string]: any;
}

export interface ContentItem {
  contentId?: string;
  contentType?: string;
  moduleId?: string;
  moduleType?: string;
  info?: ContentInfo;
  /** Where the person got to, on a "continue watching" card. */
  progressSec?: number;
  durationSec?: number;
  /** A sponsor's card: it opens their page, not a video. */
  ad?: AdCreative & { imageUrl?: string; rotation?: { rotateSec?: number; ads: AdRotationEntry[] } };
  actions?: CardAction[];
  audienceCount?: number;
  /** The count is made up for a demo, and must not pass as real. */
  audienceSimulated?: boolean;
  sponsorBadge?: SponsorBadge;
  collaborations?: Collaboration[];
  /** A card for a game (`game.play`): which, and where it is played. */
  gameId?: string;
  playAt?: string;
  /** The sub-heading it sits under inside a panel. */
  group?: string;
  /** What tapping it does, when the server says so (Home's shelves). */
  action?: ItemAction;
}

/** An esports card with a live broadcast the app can show. */
export interface WatchNow { label?: string; count?: number; platform?: string; route?: string }

export interface ItemAction { type: 'OpenScreen' | 'Call' | string; route?: string; method?: string; label?: string; tab?: string; focus?: string; removeWhenDone?: boolean }

export type ShelfStyle = 'banner' | 'row' | 'grid' | 'list';
export type CardSize = 'small' | 'medium' | 'large';
/** How the admin wants a shelf drawn on this device. */
export interface Display { style?: ShelfStyle; cardSize?: CardSize }

export interface CardAction { actionId: string; label: string; type?: string; route?: string; method?: string; tab?: string; focus?: string }
export interface SponsorBadge { label: string; logoUrl?: string; colorHex?: string }
export interface Collaboration {
  id?: string; kind: string; name: string; logoUrl?: string; linkUrl?: string;
  /** "Paid partnership" when it was paid for: always shown. */
  label?: string;
}
export interface Branding {
  appName?: string; logoUrl?: string; primaryColorHex?: string; accentColorHex?: string; backgroundColorHex?: string;
}

export interface ContainerModule {
  moduleId?: string;
  moduleType?: string;
  title?: string;
  items?: ContentItem[];
  display?: Display;
  /** "center": the shelf to keep in the middle. */
  position?: string;
  total?: number;
  /** A season-league rail: which competition it is and whether the viewer follows it. */
  competitionId?: string;
  followed?: boolean;
  /** "View all": opens the full list behind a short row. */
  viewAll?: { label?: string; type?: string; route?: string; count?: number };
}

// ─────────────────────────────────────────────────────────────────────────────
//  CONTAINER
// ─────────────────────────────────────────────────────────────────────────────

export interface ContainerResponse {
  containerId?: string;
  /** "shelves": draw `modules` top to bottom, each as its own kind of shelf. */
  layout?: string;
  title?: string;
  containerScope?: string;
  autoCloseWithVideo?: boolean;
  modules?: ContainerModule[];
  featured?: ContentItem;
  featuredDisplay?: Display;
  /** The whole top-matches shelf, beside `modules`; `featured` is its first card. */
  featuredMatches?: ContainerModule;
  emptyMessage?: string;
  nextPageUrl?: string;
  /** A container that changes by the second (betting) says how often to look again. */
  refreshSec?: number;
  /** Rows about this person, fetched on their own: no items inline. */
  panels?: ServerPanel[];
}

export interface ServerPanel { moduleId: string; moduleType?: string; title?: string; dataUrl: string; displayOrder?: number }

// ─────────────────────────────────────────────────────────────────────────────
//  CONTENT DETAIL
// ─────────────────────────────────────────────────────────────────────────────

export interface PanelHeaderButtons {
  showClose?: boolean;
  showMinimize?: boolean;
  showResize?: boolean;
  showMove?: boolean;
  showPin?: boolean;
}

export interface ContextPanel {
  panelId?: string;
  panelType?: string;
  title?: string;
  iconName?: string;
  badge?: string;
  badgeColor?: string;
  priority?: number;
  isDefault?: boolean;
  autoClose?: string;
  refreshSec?: number;
  uiComponent?: string;
  dataUrl?: string;
  payload?: any;
  defaultDisplay?: string;
  defaultSize?: string;
  headerButtons?: PanelHeaderButtons;
  preferredSide?: string;
}

export interface AdRotationEntry {
  advertiserName?: string; title?: string; subtitle?: string; imageUrl?: string; ctaUrl?: string; ctaLabel?: string; trackingId?: string; sponsored?: boolean;
  adType?: 'direct' | 'partner' | 'exchange' | 'house' | string;
  placementHint?: { type?: string; paidBy?: string; style?: string; size?: string; gridAfterCard?: number; matchSlot?: string; rank?: number };
}

export interface AdCreative {
  type?: string;
  advertiserName?: string;
  ctaUrl?: string;
  ctaLabel?: string;
  trackingId?: string;
  impressionUrl?: string;
  adUnitPath?: string;
}

export interface AdVideoSlot {
  creative?: AdCreative;
  videoUrl?: string;
  durationSec?: number;
  skippable?: boolean;
  skipAfterSec?: number;
  atSec?: number;
}

export interface AdSchedule {
  enabled?: boolean;
  preroll?: AdVideoSlot;
  midrolls?: AdVideoSlot[];
  postroll?: AdVideoSlot;
  frequencyCaps?: {
    maxAdsPerSession?: number;
    minSecsBetweenAds?: number;
    maxMidrollsPerVideo?: number;
  };
}

export interface BrandExperience {
  type?: string;
  brandName?: string;
  accentColorHex?: string;
  skyboxUrl?: string;
  overlayImageUrl?: string;
  objectUrl?: string;
  ctaUrl?: string;
  ctaLabel?: string;
  durationSec?: number;
  dismissible?: boolean;
  trackingId?: string;
  impressionUrl?: string;
}

export interface PremiumUpsell {
  enabled?: boolean;
  title?: string;
  bodyText?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  dismissLabel?: string;
  monthlyPrice?: number;
  annualPrice?: number;
  currency?: string;
  trialPeriod?: string;
  showAfterSec?: number;
  bulletPoints?: string[];
}

export interface LiveChatPayload {
  enabled?: boolean;
  roomId?: string;
  provider?: string;
  currentViewers?: number;
}

export interface ContentDetail {
  detailId?: string;
  item?: ContentItem;
  contextPanels?: ContextPanel[];
  adSchedule?: AdSchedule;
  brandExperiences?: BrandExperience[];
  premiumUpsell?: PremiumUpsell;
  liveChat?: LiveChatPayload | null;
  /** Sold or demo adverts around the video. Absent for paying viewers. */
  pauseAd?: PlacedAd;
  bannerAd?: PlacedAd;
  sponsor?: SponsorPlacement;
  endCard?: EndCard;
}

export interface PlacedAd { creative?: AdCreative; imageUrl?: string; clickUrl?: string }
export interface SponsorPlacement { creative?: AdCreative; provider?: string }
export interface EndCard {
  title?: string; subtitle?: string; imageUrl?: string;
  ctas?: { label?: string; ctaUrl?: string; creative?: AdCreative }[];
}
