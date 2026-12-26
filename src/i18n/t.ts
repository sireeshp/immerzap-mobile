/** The app's own words, in the person's language. The server's `localeBundle.strings` holds them by key; the English given here is what shows when a key is missing. */
import { useSyncExternalStore } from 'react';
import { queryClient } from '@/api/queryClient';

type Strings = Record<string, string>;
type Bundle = { localeBundle?: { strings?: Strings } };
const EMPTY: Strings = {};

// Read from the shared cache, so any component can use it and it redraws when the layout (and so the language) arrives.
const read = (): Strings => (queryClient.getQueryData<Bundle>(['layout']))?.localeBundle?.strings ?? EMPTY;
const watch = (f: () => void) => queryClient.getQueryCache().subscribe(f);

export function useT(): (key: string, english: string, vars?: Record<string, string | number>) => string {
  const strings = useSyncExternalStore(watch, read, read);
  return (key, english, vars) => {
    const text = strings[key] || english;
    return vars ? text.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m)) : text;
  };
}
