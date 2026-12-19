/**
 * Where the phone is, as a country and state, for the server's geo rules.
 * It can only restrict what is offered, never unlock it. The position itself never leaves the phone.
 * The permission is asked for only from a button; after that it is read quietly.
 */
import * as Location from 'expo-location';
import { useEffect, useSyncExternalStore } from 'react';
import { Linking, Platform } from 'react-native';
import { queryClient } from './queryClient';
import { stateCode } from './states';

export type GeoPermission = 'unknown' | 'granted' | 'ask' | 'blocked';

let permission: GeoPermission = 'unknown';
let headers: Record<string, string> = {};
const listeners = new Set<() => void>();

export const geoHeaders = () => headers;

function setPermission(next: GeoPermission) {
  if (next === permission) return;
  permission = next;
  listeners.forEach(l => l());
}

async function locate() {
  const at = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 })
    ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
  const [place] = await Location.reverseGeocodeAsync(at.coords);
  const country = place?.isoCountryCode?.toUpperCase();
  const state = country ? stateCode(country, place.region) : undefined;
  const next: Record<string, string> = country ? { 'X-Geo-Country': country, ...(state ? { 'X-Geo-State': state } : {}) } : {};
  if (JSON.stringify(next) === JSON.stringify(headers)) return;
  headers = next;
  // What is allowed may have changed with the place.
  await Promise.all(['access', 'layout'].map(key => queryClient.invalidateQueries({ queryKey: [key] })));
}

/** `ask` shows the system prompt (or opens settings if it was refused for good). */
export async function refreshGeo(ask = false): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    let status = await Location.getForegroundPermissionsAsync();
    if (!status.granted && ask) {
      if (status.canAskAgain) status = await Location.requestForegroundPermissionsAsync();
      else await Linking.openSettings();
    }
    setPermission(status.granted ? 'granted' : status.canAskAgain ? 'ask' : 'blocked');
    if (status.granted) await locate();
    else headers = {};
  } catch {
    // No fix or no geocoder: the server still has the connection's location.
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

export function useGeoPermission(): GeoPermission {
  useEffect(() => { refreshGeo().catch(() => undefined); }, []);
  return useSyncExternalStore(subscribe, () => permission, () => permission);
}
