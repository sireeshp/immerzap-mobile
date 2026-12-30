import { MaterialIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

type MaterialIconName = ComponentProps<typeof MaterialIcons>['name'];

/**
 * Map server-provided iconName strings (from NavigationSchema.items[].iconName
 * and ContextPanel.iconName) to MaterialIcons names. Anything unknown falls
 * back to a neutral icon rather than crashing.
 */
const MAP: Record<string, MaterialIconName> = {
  // Bottom nav
  home: 'home',
  live_tv: 'live-tv',
  group: 'group',
  drag_indicator: 'drag-indicator',
  sports_esports: 'sports-esports',
  shopping_cart: 'shopping-cart',
  search: 'search',
  person: 'person',
  settings: 'settings',
  logout: 'logout',
  casino: 'casino',

  // Context panels
  stats: 'bar-chart',
  betting: 'casino',
  fantasy: 'emoji-events',
  predict: 'psychology',
  shop: 'storefront',
  merch: 'storefront',
  chat: 'chat',
  poll: 'poll',
  related: 'video-library',
  ar: 'view-in-ar',
  vr: 'vrpano',
  live: 'live-tv',
  rooms: 'meeting-room',

  // Account menu
  crown: 'workspace-premium',
  heart: 'favorite',
  history: 'history',
  diamond: 'diamond',
  people: 'people',
  trophy: 'emoji-events',
  wallet: 'account-balance-wallet',
  card: 'credit-card',
  trending_up: 'trending-up',
  language: 'language',
  moon: 'dark-mode',
  bell: 'notifications',
  data: 'data-usage',
  help: 'help-outline',

  bolt: 'bolt', groups: 'groups', mic: 'mic', insights: 'insights', gavel: 'gavel', auto_awesome: 'auto-awesome',
  sports_score: 'sports-score', play_circle: 'play-circle-outline', login: 'login', 'verified-user': 'verified-user',
  receipt: 'receipt-long', star: 'star', store: 'storefront', gift: 'card-giftcard', handshake: 'handshake',
  school: 'school', trending: 'trending-up', swap: 'swap-horiz', flag: 'flag', explore: 'explore',

  // Misc
  play: 'play-arrow',
  pause: 'pause',
  back: 'arrow-back',
  forward: 'arrow-forward',
  close: 'close',
  more: 'more-vert',
  lock: 'lock',
  info: 'info-outline',
  download: 'file-download',
  share: 'share',
  favorite: 'favorite-border',
  cast: 'cast',
};

export function iconFor(name?: string | null): MaterialIconName {
  if (!name) return 'circle';
  return MAP[name] ?? 'circle';
}
