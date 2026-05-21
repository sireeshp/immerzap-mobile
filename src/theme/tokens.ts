/**
 * Immerzap design tokens.
 *
 * Aesthetic direction: editorial-techno. Deep midnight base, electric accents,
 * generous monospace numerals, tight tracking on labels. Inspired by sports
 * broadcasting graphics + premium streaming apps.
 */

export const colors = {
  // Base
  void: '#06070C',          // pitch background
  ink: '#0C0E15',           // panel background
  surface: '#141826',       // elevated panel
  surfaceHi: '#1B2031',     // hover / pressed
  border: '#222839',
  borderHi: '#2E364B',

  // Text
  text: '#F1F3F8',          // primary
  textMuted: '#9097AB',     // secondary
  textDim: '#5C6378',       // tertiary / disabled
  textInverse: '#06070C',

  // Brand
  brand: '#5B8BFF',         // primary accent (matches shop panel color)
  brandHi: '#7BA1FF',
  brandLo: '#3B6FE8',

  // Semantic accents
  live: '#FF3B57',          // live red
  vod: '#F5A623',           // VOD orange
  immersive: '#A56BFF',     // 360 / VR purple
  win: '#23E37D',           // wins / positive odds
  loss: '#FF5870',          // losses
  fantasy: '#FF6F00',       // DFS orange
  predict: '#7C4DFF',       // predict purple
  betting: '#00C853',       // betting green
  warning: '#FFBF47',

  // Tints (transparent over surface)
  scrim: 'rgba(6, 7, 12, 0.72)',
  scrimSoft: 'rgba(6, 7, 12, 0.5)',
  glassLight: 'rgba(255, 255, 255, 0.04)',
  glassMed: 'rgba(255, 255, 255, 0.08)',
} as const;

export const radius = {
  none: 0,
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  pill: 999,
} as const;

export const spacing = {
  xs: 4,
  s: 8,
  m: 12,
  l: 16,
  xl: 20,
  xxl: 28,
  xxxl: 40,
} as const;

export const typography = {
  // Display: editorial heading
  display: {
    fontFamily: 'System',
    fontWeight: '800' as const,
    letterSpacing: -0.5,
  },
  // Title: section headers
  title: {
    fontFamily: 'System',
    fontWeight: '700' as const,
    letterSpacing: -0.2,
  },
  // Body
  body: {
    fontFamily: 'System',
    fontWeight: '500' as const,
  },
  bodyStrong: {
    fontFamily: 'System',
    fontWeight: '600' as const,
  },
  // Eyebrow / chip / all-caps label
  eyebrow: {
    fontFamily: 'System',
    fontWeight: '700' as const,
    letterSpacing: 1.4,
    textTransform: 'uppercase' as const,
  },
  // Monospace numerals (odds, scores, durations)
  mono: {
    fontFamily: 'Courier',
    fontWeight: '700' as const,
  },
} as const;

export const sizes = {
  xs: 10,
  s: 12,
  m: 14,
  l: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  display: 42,
} as const;

export const shadows = {
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.4,
    shadowRadius: 24,
    elevation: 8,
  },
  pop: {
    shadowColor: colors.brand,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 6,
  },
} as const;

/** Map ContentInfo flags → accent color for badges, glows, etc. */
export function accentForContent(opts: {
  isLive?: boolean;
  is360?: boolean;
  badgeLabel?: string;
}): string {
  if (opts.isLive) return colors.live;
  if (opts.is360 || opts.badgeLabel === '360°') return colors.immersive;
  if (opts.badgeLabel === 'NEW') return colors.brand;
  if (opts.badgeLabel === 'DFS') return colors.fantasy;
  if (opts.badgeLabel === 'ODDS') return colors.betting;
  if (opts.badgeLabel === 'WIN') return colors.predict;
  if (opts.badgeLabel === 'VOD') return colors.vod;
  return colors.brand;
}

/** Format seconds → "12:34" / "1:23:45" */
export function fmtDuration(seconds?: number): string | null {
  if (!seconds || seconds <= 0) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}
