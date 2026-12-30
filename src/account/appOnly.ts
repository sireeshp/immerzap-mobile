/**
 * Account entries the server's menu does not list yet. Each opens a screen the app has;
 * the server menu cannot reach them. Ask the backend to add them to `menu`, then delete
 * the line here. Whether an entry shows still follows the server: `featureForPath`.
 */
import type { MaterialIcons } from '@expo/vector-icons';

export interface AppOnlyEntry {
  icon: keyof typeof MaterialIcons.glyphMap; title: string; path: string;
  detail?: string; signedIn?: boolean;
  /** Shown in the first group, ahead of the account settings. */
  top?: boolean;
}

export const APP_ONLY: AppOnlyEntry[] = [
  { icon: 'casino', title: 'Predict', path: '/predict', top: true },
  { icon: 'sports-esports', title: 'Play', path: '/play', top: true },
  { icon: 'query-stats', title: 'League of Legends history', detail: 'Pro games, players and teams since 2014', path: '/esports/lol', top: true },
  { icon: 'receipt-long', title: 'My picks', path: '/betting/bets', signedIn: true, top: true },
  { icon: 'redeem', title: 'Spend points', detail: 'Perks you can get with your points', path: '/perks', signedIn: true, top: true },
  { icon: 'notifications', title: 'Notifications', path: '/account/alerts', signedIn: true, top: true },
  { icon: 'person-add', title: 'Invite friends', detail: 'Earn points when they join', path: '/invite', signedIn: true, top: true },
  { icon: 'groups', title: 'Watch-along rooms', detail: 'Join a creator by code', path: '/fanroom/join', signedIn: true },
  { icon: 'face', title: 'Profile picture', path: '/account/avatar', signedIn: true },
  { icon: 'brightness-6', title: 'Appearance', detail: 'Dark, Light or follow your device', path: '/account/appearance' },
  { icon: 'translate', title: 'Language', detail: 'Choose the language of the app', path: '/account/language' },
  { icon: 'lock', title: 'Sign-in security', detail: 'Second step and recovery codes', path: '/account/security', signedIn: true },
  { icon: 'alternate-email', title: 'Email and phone', path: '/account/details', signedIn: true },
  { icon: 'tune', title: 'My interests', path: '/welcome?step=preferences', signedIn: true },
  { icon: 'stars', title: 'Play points', path: '/points', signedIn: true },
  { icon: 'military-tech', title: 'Badges', detail: 'Earned by playing', path: '/badges', signedIn: true },
  { icon: 'checkroom', title: 'Wardrobe', path: '/wardrobe', signedIn: true },
  { icon: 'stadium', title: 'My stadium', path: '/stadium', signedIn: true },
  { icon: 'dynamic-feed', title: 'Feed', detail: 'Posts, @tags and #topics', path: '/social/feed', signedIn: true, top: true },
  { icon: 'sports-soccer', title: 'Picks slip', path: '/betting', signedIn: true },
  { icon: 'account-balance-wallet', title: 'Wallet', detail: 'Balance and what moved it', path: '/betting/wallet', signedIn: true, top: true },
  { icon: 'emoji-events', title: 'Leaderboard', path: '/predict/leaderboard', signedIn: true, top: true },
  { icon: 'military-tech', title: 'Badges and shields', path: '/predict/achievements', signedIn: true },
  { icon: 'sports-kabaddi', title: 'Friend challenges', path: '/predict/challenges', signedIn: true, top: true },
  { icon: 'hourglass-top', title: 'Time capsules', detail: 'Seal a take, open it when it comes true', path: '/capsules', signedIn: true },
  { icon: 'sports-soccer', title: 'Market picks', detail: 'Football, basketball and esports', path: '/market-picks', signedIn: true },
  { icon: 'forum', title: 'Community predictions', path: '/predict/community', signedIn: true },
  { icon: 'health-and-safety', title: 'Responsible play', detail: 'Limits, reality check and breaks', path: '/betting/responsible', signedIn: true },
  { icon: 'fact-check', title: 'Account check', detail: 'Region, age and identity', path: '/betting/eligibility', signedIn: true },
  { icon: 'history', title: 'My casino rounds', path: '/casino/history', signedIn: true },
  { icon: 'groups', title: 'Casino live tables', path: '/casino/live' },
  { icon: 'verified-user', title: 'Casino fair play', detail: 'Check how results are made', path: '/casino/fair' },
  { icon: 'receipt-long', title: 'Billing', detail: 'Plan, invoices and codes', path: '/account/billing', signedIn: true },
  { icon: 'star', title: 'Plans', path: '/account/plans' },
  { icon: 'lock', title: 'Privacy', detail: 'Consent, blocked people and your data', path: '/account/privacy' },
  { icon: 'link', title: 'Connected accounts', path: '/account/connected', signedIn: true },
  { icon: 'security', title: 'Two-step verification', path: '/people/security', signedIn: true },
  { icon: 'health-and-safety', title: 'Safer play', detail: 'Self-exclusion, parental controls, support', path: '/wellbeing', signedIn: true },
  { icon: 'qr-code-scanner', title: 'Sign in a headset or TV', detail: 'Or continue from a headset with its code', path: '/account/link', signedIn: true },
  { icon: 'devices', title: 'Signed-in devices', path: '/account/devices', signedIn: true },
  { icon: 'favorite', title: 'Wishlist', path: '/shop/wishlist', signedIn: true },
  { icon: 'gavel', title: 'Auctions', path: '/shop/auctions' },
  { icon: 'shopping-cart', title: 'Cart', path: '/shop/cart', signedIn: true },
  { icon: 'confirmation-number', title: 'My passes', path: '/passes', signedIn: true },
  { icon: 'redeem', title: 'Redeem a code', detail: 'Enter a code or link to unlock a perk', path: '/shop/coupons', signedIn: true },
  { icon: 'home', title: 'Proof of address', path: '/account/address', signedIn: true },
  { icon: 'place', title: 'Confirm your location', path: '/account/location', signedIn: true },
];
