/**
 * Immerzap design tokens.
 *
 * Aesthetic direction: editorial-techno. Deep midnight base, electric accents,
 * generous monospace numerals, tight tracking on labels.
 */

export const colors = {
  // Base
  void: '#06070C',
  ink: '#0C0E15',
  surface: '#141826',
  surfaceHi: '#1B2031',
  border: '#222839',
  borderHi: '#2E364B',

  // Text
  text: '#F1F3F8',
  textMuted: '#9097AB',
  textDim: '#5C6378',
  textInverse: '#06070C',

  // Brand
  brand: '#5B8BFF',
  brandHi: '#7BA1FF',
  brandLo: '#3B6FE8',

  // Semantic accents
  live: '#FF3B57',
  vod: '#F5A623',
  immersive: '#A56BFF',
  ar: '#00E0C7',
  win: '#23E37D',
  loss: '#FF5870',
  fantasy: '#FF6F00',
  predict: '#7C4DFF',
  betting: '#00C853',
  warning: '#FFBF47',
  locked: '#FFBF47',

  // Tints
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
  display: {
    fontFamily: 'System',
    fontWeight: '800' as const,
    letterSpacing: -0.5,
  },
  title: {
    fontFamily: 'System',
    fontWeight: '700' as const,
    letterSpacing: -0.2,
  },
  body: {
    fontFamily: 'System',
    fontWeight: '500' as const,
  },
  bodyStrong: {
    fontFamily: 'System',
    fontWeight: '600' as const,
  },
  eyebrow: {
    fontFamily: 'System',
    fontWeight: '700' as const,
    letterSpacing: 1.4,
    textTransform: 'uppercase' as const,
  },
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

/**
 * Pick an accent color for a piece of content.
 * Schema-supplied `badgeColor` wins; otherwise derive from flags/label.
 */
export function accentForContent(opts: {
  isLive?: boolean;
  is360?: boolean;
  canEnableAR?: boolean;
  badgeLabel?: string;
  badgeColor?: string;
}): string {
  if (opts.badgeColor && /^#?[0-9a-fA-F]{3,8}$/.test(opts.badgeColor)) {
    return opts.badgeColor.startsWith('#') ? opts.badgeColor : `#${opts.badgeColor}`;
  }
  if (opts.isLive) return colors.live;
  if (opts.canEnableAR) return colors.ar;
  if (opts.is360 || opts.badgeLabel === '360°') return colors.immersive;
  switch (opts.badgeLabel) {
    case 'NEW': return colors.brand;
    case 'DFS': return colors.fantasy;
    case 'ODDS': return colors.betting;
    case 'WIN': return colors.predict;
    case 'VOD': return colors.vod;
    case 'AR': return colors.ar;
    default: return colors.brand;
  }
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

/** Format a Commerce price + currency to display string. */
export function fmtPrice(price?: number, currency = 'USD'): string | null {
  if (price == null || !isFinite(price)) return null;
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(price);
  } catch {
    return `${currency} ${price.toFixed(2)}`;
  }
}
