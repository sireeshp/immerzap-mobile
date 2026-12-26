/** How a shelf is drawn: the server's `display`, else the same built-in looks it uses. */
import type { CardSize, ContainerModule, Display, ShelfStyle } from '@/types/content';

const STYLES: ShelfStyle[] = ['banner', 'row', 'grid', 'list'];
const SIZES: CardSize[] = ['small', 'medium', 'large'];

const LOOKS: Record<string, [ShelfStyle, CardSize]> = {
  FeaturedBanner: ['banner', 'large'],
  AdBanner: ['banner', 'medium'],
  GameGrid: ['grid', 'small'],
  BettingGrid: ['list', 'medium'],
  FeaturedLiveMatch: ['list', 'medium'],
  RoomGrid: ['list', 'medium'],
  AudioRoomGrid: ['list', 'medium'],
  ProductGrid: ['grid', 'medium'],
};

export function lookFor(module: ContainerModule): { style: ShelfStyle; cardSize: CardSize } {
  const [style, cardSize] = LOOKS[module.moduleType ?? ''] ?? ['row', 'medium'];
  const sent: Display = module.display ?? {};
  return {
    // A value this version does not know keeps the built-in one.
    style: STYLES.find(s => s === sent.style) ?? style,
    cardSize: SIZES.find(s => s === sent.cardSize) ?? cardSize,
  };
}

export const ROW_CARD: Record<CardSize, { width: number; height: number }> = {
  small: { width: 130, height: 80 },
  medium: { width: 180, height: 110 },
  large: { width: 260, height: 150 },
};
export const BANNER_HEIGHT: Record<CardSize, number> = { small: 120, medium: 170, large: 220 };
export const THUMB: Record<CardSize, { width: number; height: number }> = {
  small: { width: 96, height: 56 },
  medium: { width: 120, height: 70 },
  large: { width: 160, height: 96 },
};
export const HERO_HEIGHT: Record<CardSize, number> = { small: 190, medium: 270, large: 380 };

const GRID_MIN: Record<CardSize, number> = { small: 105, medium: 160, large: 300 };

/** As many columns as fit, so a tablet or a turned phone gets more. */
export function gridCard(size: CardSize, available: number, gap: number, scale = 1): { width: number; height: number } {
  const columns = Math.max(1, Math.floor((available + gap) / (GRID_MIN[size] * scale + gap)));
  const width = Math.floor((available - gap * (columns - 1)) / columns);
  return { width, height: Math.round(width * 0.62) };
}
