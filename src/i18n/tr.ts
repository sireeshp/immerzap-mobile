/**
 * The app's own words by their English text. The key is made from the English (`ui.` + its letters), so a screen
 * reads `tr('Sign in')` and the server's `localeBundle.strings['ui.sign_in']` replaces it when there is one.
 * `npm run strings` lists every key the app asks for, for translation.
 */
import { queryClient } from '@/api/queryClient';

type Bundle = { localeBundle?: { strings?: Record<string, string> } };

export function keyOf(english: string): string {
  const slug = english.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '');
  if (slug.length <= 60) return `ui.${slug}`;
  let h = 0;
  for (const c of english) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return `ui.${slug.slice(0, 50)}_${h.toString(36)}`;
}

export function tr(english: string): string {
  const strings = queryClient.getQueryData<Bundle>(['layout'])?.localeBundle?.strings;
  return strings?.[keyOf(english)] || english;
}
