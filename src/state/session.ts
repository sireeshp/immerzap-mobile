/**
 * Tiny user-context store. No external state lib needed.
 * Persisted via expo-secure-store. Falls back to sensible defaults.
 *
 * Server `userTier` in AppLayout takes precedence when fresher than local.
 */

import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';

const KEY_TOKEN = 'immerzap_token';
const KEY_TIER = 'immerzap_tier';
const KEY_REGION = 'immerzap_region';
const KEY_AGE = 'immerzap_age_verified';

export type UserTier = 'free' | 'premium' | 'ppv';

export interface UserSession {
  token: string;
  tier: UserTier;
  region: string;
  ageVerified: 0 | 1 | 2; // 0 unverified, 1 soft, 2 hard
}

const defaults: UserSession = {
  token: 'test_user_token_001',
  tier: 'free',
  region: 'US',
  ageVerified: 1,
};

let mem: UserSession = { ...defaults };
let loaded = false;
const listeners = new Set<(s: UserSession) => void>();

async function load(): Promise<UserSession> {
  if (loaded) return mem;
  try {
    const [token, tier, region, age] = await Promise.all([
      SecureStore.getItemAsync(KEY_TOKEN),
      SecureStore.getItemAsync(KEY_TIER),
      SecureStore.getItemAsync(KEY_REGION),
      SecureStore.getItemAsync(KEY_AGE),
    ]);
    mem = {
      token: token ?? defaults.token,
      tier: (tier as UserTier) ?? defaults.tier,
      region: region ?? defaults.region,
      ageVerified: (age ? (parseInt(age, 10) as 0 | 1 | 2) : defaults.ageVerified),
    };
  } catch {
    // SecureStore unavailable (web, simulator weirdness) — fall through with defaults
  }
  loaded = true;
  return mem;
}

export function getSessionSync(): UserSession {
  return mem;
}

export async function getSession(): Promise<UserSession> {
  return load();
}

export async function setSession(patch: Partial<UserSession>): Promise<void> {
  await load();
  mem = { ...mem, ...patch };
  const writes: Promise<void>[] = [];
  if (patch.token !== undefined) writes.push(SecureStore.setItemAsync(KEY_TOKEN, mem.token));
  if (patch.tier !== undefined) writes.push(SecureStore.setItemAsync(KEY_TIER, mem.tier));
  if (patch.region !== undefined) writes.push(SecureStore.setItemAsync(KEY_REGION, mem.region));
  if (patch.ageVerified !== undefined)
    writes.push(SecureStore.setItemAsync(KEY_AGE, String(mem.ageVerified)));
  await Promise.all(writes).catch(() => undefined);
  listeners.forEach(l => l(mem));
}

/** React hook for live session. */
export function useSession(): UserSession {
  const [s, setS] = useState<UserSession>(mem);
  useEffect(() => {
    let active = true;
    load().then(v => active && setS(v));
    const l = (v: UserSession) => setS(v);
    listeners.add(l);
    return () => {
      active = false;
      listeners.delete(l);
    };
  }, []);
  return s;
}

/** Tier comparison: premium > ppv > free. PPV unlocks paid content; premium unlocks all. */
export function tierMeets(have: UserTier, need?: string): boolean {
  if (!need || need === 'free') return true;
  if (need === 'ppv') return have === 'ppv' || have === 'premium';
  if (need === 'premium') return have === 'premium';
  return true;
}
