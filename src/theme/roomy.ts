/** More room on tablets and other large screens. Phones are unchanged. */
import { useWindowDimensions } from 'react-native';
import { spacing } from './tokens';

/** The widest a page of text and controls, and a video page, are drawn. */
export const COLUMN = 720;
export const WIDE_COLUMN = 900;

export function useRoomy() {
  const { width } = useWindowDimensions();
  const large = width >= 600;
  // Rows of cards: one on a phone, two on a tablet, three on a desktop screen.
  const columns = width >= 1100 ? 3 : large ? 2 : 1;
  return { large, width, columns, gutter: large ? spacing.xxl : spacing.l, scale: large ? 1.3 : 1 };
}

/** Holds a block in the middle, no wider than `maxWidth`. */
export const column = (maxWidth: number) => ({ width: '100%' as const, maxWidth, alignSelf: 'center' as const });
