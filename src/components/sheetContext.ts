/** A screen can be drawn inside a dialog over the match page. Inside it, its parameters come from here, not from the address. */
import { createContext, useContext } from 'react';
import { useLocalSearchParams } from 'expo-router';

export const SheetContext = createContext<{ params: Record<string, string>; close: () => void; /** Opens another screen in this same dialog; false when it has to be a page. */ open: (path: string) => boolean } | null>(null);

export function useRouteParams<T extends Record<string, string | undefined>>(): T {
  const sheet = useContext(SheetContext);
  const route = useLocalSearchParams();
  return (sheet ? sheet.params : route) as unknown as T;
}
