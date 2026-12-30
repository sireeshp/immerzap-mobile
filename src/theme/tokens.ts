/**
 * Immerzap design tokens.
 *
 * Aesthetic direction: editorial-techno. Deep midnight base, electric accents,
 * generous monospace numerals, tight tracking on labels.
 */

import { Appearance, Platform, useColorScheme } from 'react-native';

export const darkColors = {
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

export type Palette = Record<keyof typeof darkColors, string>;

export const lightColors: Palette = {
  // Base
  void: '#F6F7FB',
  ink: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceHi: '#EEF0F6',
  border: '#E1E4EE',
  borderHi: '#C6CBDA',

  // Text
  text: '#12141C',
  textMuted: '#4F566A',
  textDim: '#636A7E',
  textInverse: '#FFFFFF',

  // Brand
  brand: '#2F5FE0',
  brandHi: '#2450C7',
  brandLo: '#1C41A6',

  // Semantic accents (darker, so they read on white)
  live: '#C8102E',
  vod: '#8F5300',
  immersive: '#7A3FD6',
  ar: '#00695F',
  win: '#08703A',
  loss: '#C4243F',
  fantasy: '#A84800',
  predict: '#6232E0',
  betting: '#08703A',
  warning: '#835800',
  locked: '#835800',

  // Tints
  scrim: 'rgba(18, 20, 28, 0.48)',
  scrimSoft: 'rgba(18, 20, 28, 0.28)',
  glassLight: 'rgba(18, 20, 28, 0.04)',
  glassMed: 'rgba(18, 20, 28, 0.08)',
};

const MODE_KEY = 'immerzap.theme';

/** The choice saved on this device: read at once (browser storage on the web, the keychain on a phone), so the first screen is already in the right colours. */
export function savedThemeMode(): ThemeMode {
  try {
    const v = Platform.OS === 'web'
      ? (typeof localStorage !== 'undefined' ? localStorage.getItem(MODE_KEY) : null)
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      : (require('expo-secure-store') as { getItem: (k: string) => string | null }).getItem(MODE_KEY);
    return v === 'light' || v === 'system' ? v : 'dark';
  } catch { return 'dark'; }
}

function systemScheme(): 'light' | 'dark' {
  try {
    if (Platform.OS === 'web') return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    return Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
  } catch { return 'dark'; }
}

/** The palette in use: chosen once when the app starts, because every screen's styles are built from it at that moment. */
let live: Palette = resolveColors(savedThemeMode(), systemScheme());
export const isLightTheme = () => live === lightColors;

/** `colors` follows the person's choice (Dark by default). Style sheets read it as the app loads. */
export const colors: Palette = new Proxy({} as Palette, {
  get: (_t, k) => live[k as keyof Palette],
  ownKeys: () => Reflect.ownKeys(live),
  getOwnPropertyDescriptor: (_t, k) => ({ enumerable: true, configurable: true, value: live[k as keyof Palette] }),
});

/**
 * Save the choice. The web page reloads at once to redraw in the new colours; a phone keeps it for the next start
 * and returns 'restart' so the screen can say so.
 */
export function saveThemeMode(mode: ThemeMode): 'reloaded' | 'restart' | 'same' {
  const was = savedThemeMode();
  try {
    if (Platform.OS === 'web') localStorage.setItem(MODE_KEY, mode);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    else (require('expo-secure-store') as { setItem: (k: string, v: string) => void }).setItem(MODE_KEY, mode);
  } catch { /* the choice is simply not kept */ }
  if (was === mode) return 'same';
  if (Platform.OS === 'web' && typeof location !== 'undefined') { location.reload(); return 'reloaded'; }
  return 'restart';
}

/** On the web, 'System' follows the device: when the device switches, redraw. */
if (Platform.OS === 'web' && typeof matchMedia !== 'undefined' && savedThemeMode() === 'system') {
  try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => location.reload()); } catch { /* old browser */ }
}

/** Video player and stream overlays stay dark in both themes. */
export const videoColors: Palette = darkColors;

export type ThemeMode = 'dark' | 'light' | 'system';

/** Dark is the default. 'system' follows the device and falls back to dark. */
export function resolveColors(mode: ThemeMode, system?: string | null): Palette {
  const scheme = mode === 'system' ? system : mode;
  return scheme === 'light' ? lightColors : darkColors;
}

export function useColors(mode: ThemeMode = 'dark'): Palette {
  return resolveColors(mode, useColorScheme());
}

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

/**
 * Fonts. Text: the phone's own font on iOS (SF Pro) and Android (Roboto), Inter on the web.
 * Numbers (scores, points): Menlo on iOS, Roboto Mono on Android (bundled, loaded in the root layout), JetBrains Mono on the web.
 */
export const TEXT_FONT = Platform.select({ web: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", default: 'System' }) as string;
const MONO = Platform.select({
  ios: { fontFamily: 'Menlo', fontWeight: '700' as const },
  android: { fontFamily: 'RobotoMono_700Bold', fontWeight: 'normal' as const },
  default: { fontFamily: "'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace", fontWeight: '700' as const },
});

export const typography = {
  display: {
    fontFamily: TEXT_FONT,
    fontWeight: '800' as const,
    letterSpacing: -0.5,
  },
  title: {
    fontFamily: TEXT_FONT,
    fontWeight: '700' as const,
    letterSpacing: -0.2,
  },
  body: {
    fontFamily: TEXT_FONT,
    fontWeight: '500' as const,
  },
  bodyStrong: {
    fontFamily: TEXT_FONT,
    fontWeight: '600' as const,
  },
  eyebrow: {
    fontFamily: TEXT_FONT,
    fontWeight: '700' as const,
    letterSpacing: 1.4,
    textTransform: 'uppercase' as const,
  },
  mono: MONO,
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
}, palette: Palette = darkColors): string {
  if (opts.badgeColor && /^#?[0-9a-fA-F]{3,8}$/.test(opts.badgeColor)) {
    return opts.badgeColor.startsWith('#') ? opts.badgeColor : `#${opts.badgeColor}`;
  }
  if (opts.isLive) return palette.live;
  if (opts.canEnableAR) return palette.ar;
  if (opts.is360 || opts.badgeLabel === '360°') return palette.immersive;
  switch (opts.badgeLabel) {
    case 'NEW': return palette.brand;
    case 'DFS': return palette.fantasy;
    case 'ODDS': return palette.betting;
    case 'WIN': return palette.predict;
    case 'VOD': return palette.vod;
    case 'AR': return palette.ar;
    default: return palette.brand;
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