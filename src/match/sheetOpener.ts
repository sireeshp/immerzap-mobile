/** Which dialog a match-page path opens, and the hook the match page's dialog host registers. A file of its own so screens can ask for a dialog without importing the dialog's contents (that made a loop). */
export type Want = { kind: 'hitormiss' | 'xi' | 'screen' | 'invite' | 'room' | 'challenge' | 'fantasy' | 'product' | 'stream' | 'golive' | 'rooms' | 'momentum' | 'squad' | 'billboards' | 'tactics' | 'coach' | 'shows' | 'makegame' | 'market' | 'leaderboard' | 'achievements' | 'community' | 'bets' | 'tiers'; params: Record<string, string> };
let opener: ((w: Want | null) => void) | null = null;

/** Which dialog a path belongs to, or null when it has to be a page. */
export function parse(path: string): Want | null {
  let m = path.match(/^\/hitormiss\/([^/?]+)/);
  if (m) return { kind: 'hitormiss', params: { matchId: m[1]! } };
  m = path.match(/^\/(billboards|tactics|coach)\/([^/?]+)/);
  if (m) return { kind: m[1] as 'billboards' | 'tactics' | 'coach', params: { matchId: m[2]! } };
  m = path.match(/^\/squad\/([^/?]+)/);
  if (m) return { kind: 'squad', params: { matchId: m[1]! } };
  m = path.match(/^\/momentum\/([^/?]+)/);
  if (m) return { kind: 'momentum', params: { matchId: m[1]! } };
  m = path.match(/^\/fantasy\/xi\/([^/?]+)/);
  if (m) return { kind: 'xi', params: { matchId: m[1]! } };
  m = path.match(/^\/fantasy\/([^/?]+)(?:\?contest=([^&]+))?$/);
  if (m) return { kind: 'fantasy', params: { matchId: m[1]!, ...(m[2] ? { contest: m[2] } : {}) } };
  m = path.match(/^\/sheet\/stream\/([^/?]+)/);
  if (m) return { kind: 'stream', params: { matchId: m[1]! } };
  m = path.match(/^\/shop\/(?!cart|wishlist|orders|auctions|moments|coupons|design|checkout|products)([^/?]+)$/);
  if (m) return { kind: 'product', params: { id: m[1]! } };
  m = path.match(/^\/screen\/([^/?]+)(?:\?matchId=([^&]+))?/);
  if (m) return { kind: 'screen', params: { screenId: m[1]!, ...(m[2] ? { matchId: m[2] } : {}) } };
  m = path.match(/^\/invite\?kind=match&target=([^&]+)/);
  if (m) return { kind: 'invite', params: { kind: 'match', target: m[1]! } };
  m = path.match(/^\/fanroom\/new\?matchId=([^&]+)/);
  if (m) return { kind: 'room', params: { matchId: m[1]! } };
  m = path.match(/^\/predict\/create\?matchId=([^&]+)/);
  if (m) return { kind: 'challenge', params: { matchId: m[1]! } };
  m = path.match(/^\/market\/([^/?]+)\/([^/?]+)(?:\?q=(.*))?/);
  if (m) return { kind: 'market', params: { matchId: decodeURIComponent(m[1]!), key: decodeURIComponent(m[2]!), ...(m[3] ? { q: decodeURIComponent(m[3]) } : {}) } };
  if (/^\/predict\/leaderboard/.test(path)) return { kind: 'leaderboard', params: {} };
  if (/^\/predict\/achievements/.test(path)) return { kind: 'achievements', params: {} };
  m = path.match(/^\/predict\/community(?:\?matchId=([^&]+))?/);
  if (m) return { kind: 'community', params: m[1] ? { matchId: decodeURIComponent(m[1]) } : {} };
  if (/^\/predict\/tiers/.test(path)) return { kind: 'tiers', params: {} };
  if (/^\/betting\/bets/.test(path)) return { kind: 'bets', params: {} };
  m = path.match(/^\/match-games\/new\?matchId=([^&]+)/);
  if (m) return { kind: 'makegame', params: { matchId: decodeURIComponent(m[1]!) } };
  // Game shows: the list, one game, a room being played, and the maker. Inside the dialog these stay in it.
  m = path.match(/^\/shows(?:\/(room\/[^/?]+|[^/?]+))?(?:\?(.*))?$/);
  if (m) {
    const [, sub, query] = m;
    const params: Record<string, string> = { route: path, ...Object.fromEntries(new URLSearchParams(query ?? '')) };
    if (sub?.startsWith('room/')) params.code = decodeURIComponent(sub.slice(5));
    else if (sub && !['create', 'mine', 'community', 'results', 'stats', 'leaderboard', 'daily'].includes(sub)) params.gameId = decodeURIComponent(sub);
    return { kind: 'shows', params };
  }
  m = path.match(/^\/(live\/go|rooms)\?(.*)$/);
  if (m) return { kind: m[1] === 'rooms' ? 'rooms' : 'golive', params: Object.fromEntries(new URLSearchParams(m[2])) };
  return null;
}

let sheetOpen = false;
/** The dialog host says whether one is showing, so "back" can close it instead of leaving the match. */
export const markSheet = (open: boolean) => { sheetOpen = open; };
/** Opens the path in the dialog only when one is already showing: moving around inside it keeps the match behind it. */
export const stayInSheet = (path: string): boolean => sheetOpen && showInSheet(path);
export const closeSheet = (): boolean => { if (!sheetOpen || !opener) return false; opener(null); return true; };

/** Opens the dialog when a match page is showing; false means nothing can show it and the caller should navigate. */
export function showInSheet(path: string): boolean {
  const w = opener && parse(path);
  if (!w) return false;
  opener!(w);
  return true;
}


/** The dialog host tells this file how to open one; it lets go when the match page closes. */
export function setSheetOpener(fn: ((w: Want | null) => void) | null) { opener = fn; }
