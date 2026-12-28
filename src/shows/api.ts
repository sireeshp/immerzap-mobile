/** Game shows: what the server sends for the catalogue, a room and Game Night. */
import type { Field } from '@/shows/builder';

export interface Tier { points: number; name: string; blurb?: string; canAfford?: boolean; adultsOnly?: boolean; locked?: boolean; lockedReason?: string }
export interface Guide { goal: string; steps?: string[]; scoring?: string; tips?: string[] }

export interface ShowGame {
  guide?: Guide;
  rulesVersion?: string;
  /** Where to start a game with AI players straight away. */
  playNow?: string;
  gameId: string; family: string; familyLabel?: string; tagline?: string; title: string; minimumAge: number; touchEdition?: boolean; crossPlay?: 'full' | 'ranked_by_input' | 'headset_to_play'; controls?: { touch: string; vr: string }; minPlayers: number; maxPlayers: number;
  durationMinutes: number; imageUrl?: string; howToPlay: string; playAt: string; available: boolean; aiPlayerSupport: boolean;
}

export interface Catalog {
  items: ShowGame[]; regions: Record<string, string>; languages: Record<string, string>;
  /** What a host chooses when opening a room. */
  roomFields?: Field[];
  /** Table prices in play points. */
  entryTiers?: Tier[];
  createGamePoints?: number;
}

export interface Player { userId: string; name: string; score: number; bot: boolean; ai?: boolean; left?: boolean; handle?: string; ai_profile?: { model?: string; personality?: string; difficulty?: string } }

export interface Room {
  roomId: string; code: string; gameId: string; status: 'lobby' | 'playing' | 'finished'; hostId: string;
  channel: string; title?: string; customGameId?: string | null; playerCount: number; spectatorCount: number; players: Player[];
  chat: { userId: string; name: string; text: string; at: string }[];
  lastReveal: { step: number; phase: string; out: string[]; reveal: Record<string, any> } | null;
  roundId?: string; round?: number; rounds?: number; phase?: string; secondsLeft?: number;
  public?: Record<string, any>; actors?: string[] | null; alive?: string[] | null; seedHash?: string;
  teams?: Record<string, string> | null;
  difficulty?: 'quick' | 'standard' | 'expert';
  maxPlayers?: number; aiCount?: number; ranked?: boolean; isPublic?: boolean;
  /** How long each step lasts; phaseSeconds is this step's full length, extensions included. */
  pace?: 'relaxed' | 'standard' | 'quick'; phaseSeconds?: number;
  /** Present once a game has finished. */
  summary?: Record<string, any>;
  /** What talking is allowed right now; chat and voice are always drawn, greyed with `reason` when closed. */
  talk?: { chat?: { open: boolean; reason?: string; max?: number }; voice?: { open: boolean; reason?: string; room?: string; tokenUrl?: string } };
  entryPoints?: number;
  prizes?: { rank: number; points: number }[];
  prizesPaid?: Record<string, number>;
  guide?: Guide;
  /** The AI presenter of a game started with Play now. */
  aiHost?: { name: string; title?: string; line?: string };
  you?: {
    score: number; private: Record<string, any>; moved: boolean; yourTurn: boolean;
    /** What to do right now, in one sentence. */
    help?: string; exampleMove?: unknown; isHost?: boolean; extensionsLeft?: number;
  };
  /** Only the host gets this. */
  hostControls?: { canEndPhase?: boolean; canCall?: boolean; callOptions?: string[]; callHelp?: string };
}

export interface Night {
  nightId: string; title: string; startsAt: string; state: 'upcoming' | 'playing' | 'break' | 'finished' | 'cancelled';
  segment: number | null; secondsLeft: number; host: { name: string; userId: string | null };
  sponsor: { name?: string }; segments: { gameId: string; title: string; minutes: number; regionName: string }[];
  offers?: { productId: string; title: string; priceMinorUnits?: number; currency?: string }[];
}

// The server names and words some games for a headset. On a phone they are flat.
const FLAT: Record<string, { title?: string; howToPlay: string }> = {
  shadow_chase_360: { title: 'Shadow Chase', howToPlay: 'One shadow hides on the board. Seekers pick squares and learn how close they came.' },
  picture_storm_360: { title: 'Picture Storm', howToPlay: 'Memorise the picture, then say where something was.' },
  spot_change_360: { title: 'Spot the Change', howToPlay: 'Study the picture, look again and say what changed.' },
  scavenger_hunt_360: { title: 'Scavenger Hunt', howToPlay: 'Read the clue, look around and tap where you think it is.' },
  dont_turn_around: { howToPlay: 'Turn to the light when asked, and ignore everything that tries to pull you away.' },
};

export const flat = <T extends { gameId: string; title: string }>(game: T): T => ({ ...game, ...FLAT[game.gameId] });
export const flatCatalog = (c: Catalog): Catalog => ({ ...c, items: c.items.map(flat) });
export const flatRules = (gameId: string, language: string) => (language === 'en' ? FLAT[gameId]?.howToPlay : undefined);

export const label = (text: string) => text.replace(/_/g, ' ');

/** Computer players to ask for so one person can start. A game that needs a headset seats a phone as a watcher, so they fill every place. */
export const startingBots = (g: { minPlayers: number; crossPlay?: string }) =>
  Math.max(0, Math.min(20, g.crossPlay === 'headset_to_play' ? g.minPlayers : g.minPlayers - 1));

/** Card codes such as "Td" read as "10♦". */
export const card = (code: string) => `${code[0] === 'T' ? '10' : code[0]}${({ s: '♠', h: '♥', d: '♦', c: '♣' } as Record<string, string>)[code[1]] ?? code[1]}`;

/** Ids become names wherever they appear in what the server reveals. */
/** A computer player is called plain "Nova", not "AI Nova · AI": the server's "AI " prefix is dropped. */
export const plainName = (name: string) => name.replace(/^AI\s+/i, '');
export const namer = (players: Player[]) => (id: string) => plainName(players.find(p => p.userId === id)?.name ?? id);

/** Where a game that has its own screens is played. */
export function pathFor(gameId: string, playAt: string) {
  if (playAt.startsWith('/casino/')) return `/casino/${encodeURIComponent(gameId)}`;
  if (playAt === '/betting/matches') return '/betting';
  if (playAt === '/fantasy/matches') return '/fantasy';
  return '/games';
}
