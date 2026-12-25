/**
 * Account entries the server's menu does not list yet. Each opens a screen the app has;
 * the server menu cannot reach them. Ask the backend to add them to `menu`, then delete
 * the line here. Whether an entry shows still follows the server: `featureForPath`.
 */
import type { MaterialIcons } from '@expo/vector-icons';

export interface AppOnlyEntry {
  icon: keyof typeof MaterialIcons.glyphMap; title: string; path: string;
  detail?: string; signedIn?: boolean;
}

export const APP_ONLY: AppOnlyEntry[] = [
  { icon: 'person-add', title: 'Invite friends', detail: 'Earn points when they join', path: '/invite', signedIn: true },
  { icon: 'payments', title: 'Creator earnings', detail: 'Your code, fans and payouts', path: '/creator/earnings', signedIn: true },
  { icon: 'groups', title: 'Watch-along rooms', detail: 'Join a creator by code', path: '/fanroom/join', signedIn: true },
  { icon: 'face', title: 'Profile picture', path: '/account/avatar', signedIn: true },
  { icon: 'lock', title: 'Sign-in security', detail: 'Second step and recovery codes', path: '/account/security', signedIn: true },
  { icon: 'alternate-email', title: 'Email and phone', path: '/account/details', signedIn: true },
  { icon: 'tune', title: 'My interests', path: '/welcome?step=preferences', signedIn: true },
  { icon: 'stars', title: 'Play points', path: '/points', signedIn: true },
  { icon: 'military-tech', title: 'Badges', detail: 'Earned by playing', path: '/badges', signedIn: true },
  { icon: 'checkroom', title: 'Wardrobe', path: '/wardrobe', signedIn: true },
  { icon: 'stadium', title: 'My stadium', path: '/stadium', signedIn: true },
  { icon: 'mail', title: 'Messages', path: '/social/messages', signedIn: true },
  { icon: 'sports-soccer', title: 'Betting balance and slip', path: '/betting', signedIn: true },
  { icon: 'account-balance-wallet', title: 'Wallet', detail: 'Balance and what moved it', path: '/betting/wallet', signedIn: true },
  { icon: 'emoji-events', title: 'Leaderboard', path: '/predict/leaderboard', signedIn: true },
  { icon: 'military-tech', title: 'Badges and shields', path: '/predict/achievements', signedIn: true },
  { icon: 'sports-kabaddi', title: 'Friend challenges', path: '/predict/challenges', signedIn: true },
  { icon: 'explore', title: 'Explore all features', path: '/explore' },
  { icon: 'hourglass-top', title: 'Time capsules', detail: 'Seal a take, open it when it comes true', path: '/capsules', signedIn: true },
  { icon: 'sports-soccer', title: 'Market picks', detail: 'Football, basketball and esports', path: '/market-picks', signedIn: true },
  { icon: 'forum', title: 'Community predictions', path: '/predict/community', signedIn: true },
  { icon: 'receipt-long', title: 'My bets', path: '/betting/bets', signedIn: true },
  { icon: 'health-and-safety', title: 'Responsible play', detail: 'Limits, reality check and breaks', path: '/betting/responsible', signedIn: true },
  { icon: 'fact-check', title: 'Account check', detail: 'Region, age and identity', path: '/betting/eligibility', signedIn: true },
  { icon: 'history', title: 'My casino rounds', path: '/casino/history', signedIn: true },
  { icon: 'groups', title: 'Casino live tables', path: '/casino/live' },
  { icon: 'verified-user', title: 'Casino fair play', detail: 'Check how results are made', path: '/casino/fair' },
  { icon: 'receipt-long', title: 'Billing', detail: 'Plan, receipts, family and codes', path: '/billing', signedIn: true },
  { icon: 'star', title: 'Plans', path: '/account/plans' },
  { icon: 'lock', title: 'Privacy', detail: 'Consent, blocked people and your data', path: '/account/privacy' },
  { icon: 'link', title: 'Connected accounts', path: '/account/connected', signedIn: true },
  { icon: 'security', title: 'Two-step verification', path: '/people/security', signedIn: true },
  { icon: 'health-and-safety', title: 'Safer play', detail: 'Self-exclusion, parental controls, support', path: '/wellbeing', signedIn: true },
  { icon: 'qr-code-scanner', title: 'Sign in a headset or TV', path: '/account/link', signedIn: true },
  { icon: 'view-in-ar', title: 'Continue from headset', detail: 'Enter the code your headset shows', path: '/account/handoff', signedIn: true },
  { icon: 'verified-user', title: 'Identity check', path: '/account/verify', signedIn: true },
  { icon: 'devices', title: 'Signed-in devices', path: '/account/devices', signedIn: true },
  { icon: 'favorite', title: 'Wishlist', path: '/shop/wishlist', signedIn: true },
  { icon: 'gavel', title: 'Auctions', path: '/shop/auctions' },
  { icon: 'shopping-cart', title: 'Cart', path: '/shop/cart', signedIn: true },
  { icon: 'confirmation-number', title: 'My passes', path: '/passes', signedIn: true },
  { icon: 'redeem', title: 'Claim a coupon drop', detail: 'Enter a drop code or link', path: '/shop/coupons', signedIn: true },
  { icon: 'home', title: 'Proof of address', path: '/account/address', signedIn: true },
  { icon: 'place', title: 'Confirm your location', path: '/account/location', signedIn: true },
];
