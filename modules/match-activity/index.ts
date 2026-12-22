/** Lock-screen live score. Only iPhones have it; elsewhere every call does nothing. */
import { requireOptionalNativeModule } from 'expo-modules-core';

export interface ActivityState { home: string; away: string; homeScore: number; awayScore: number; clock?: string | null; status: 'pre' | 'live' | 'done'; lastEvent?: string | null }
type Native = {
  isSupported(): boolean;
  start(matchId: string, home: string, away: string, homeScore: number, awayScore: number, clock: string | null, status: string, lastEvent: string | null): Promise<boolean>;
  end(matchId: string): Promise<void>;
  addListener(event: 'onToken', cb: (e: { matchId: string; token: string }) => void): { remove(): void };
};
const native = requireOptionalNativeModule<Native>('MatchActivity');

export const isSupported = () => !!native?.isSupported();
export const start = (matchId: string, s: ActivityState) =>
  native ? native.start(matchId, s.home, s.away, s.homeScore, s.awayScore, s.clock ?? null, s.status, s.lastEvent ?? null) : Promise.resolve(false);
export const end = (matchId: string) => (native ? native.end(matchId) : Promise.resolve());
export const onToken = (cb: (e: { matchId: string; token: string }) => void) => native?.addListener('onToken', cb) ?? { remove: () => undefined };
