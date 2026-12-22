/** Names for the switches the server knows. A switch the server adds later still shows, under a plain version of its key. */
export const SWITCH_NAMES: Record<string, string> = {
  social: 'Follows, comments and invites', wallet: 'Wallet', ai_jobs: 'AI Studio', subscriptions: 'Subscriptions', marketing: 'Offers and news',
  scores: 'Scores and match starts', bets: 'Match reminders', games: 'Game turns and results',
};
const ORDER = ['social', 'games', 'scores', 'bets', 'wallet', 'ai_jobs', 'subscriptions', 'marketing'];
export const nameOf = (key: string) => SWITCH_NAMES[key] ?? key.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
export const switchesOf = (prefs: Record<string, unknown> | undefined) =>
  Object.keys(prefs ?? {}).filter(k => typeof prefs![k] === 'boolean').sort((x, y) => (ORDER.indexOf(x) + 1 || 99) - (ORDER.indexOf(y) + 1 || 99) || x.localeCompare(y));

