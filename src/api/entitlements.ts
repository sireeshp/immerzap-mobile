/** What the person's plan unlocks, and the server's own upgrade cards. The app holds no plan rules: it draws what it is sent. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useSyncExternalStore } from 'react';
import { useSession } from '@/state/session';
import { api } from './http';

export interface UpgradeCardData {
  title: string; body?: string; requiredPlanName?: string; priceMinorUnits?: number; currency?: string; button?: string;
  action?: { type?: string; route?: string; planId?: string };
  /** Present only while a free trial is on offer. */
  trial?: { planId?: string; planName?: string; days?: number; atCheckout?: boolean } | boolean;
  trialButton?: string;
  /** The card-first trial starts at checkout, not by calling the no-card endpoint. */
  trialAction?: { type?: string; route?: string; planId?: string; trial?: boolean };
}
export interface Trial { available?: boolean; active?: boolean; planId?: string; planName?: string; days?: number; endsAt?: string }
export interface Entitlement { feature: string; allowed: boolean; requiredPlan?: string; upgrade?: UpgradeCardData }
export interface Entitlements { plan?: string; items: Entitlement[]; trial?: Trial }

export const useEntitlements = () => {
  const { signedIn } = useSession();
  return useQuery({ queryKey: ['entitlements', signedIn], queryFn: () => api<Entitlements>('/entitlements'), staleTime: 5 * 60_000, retry: false });
};

/** Start the free trial the server offers, then read what the plan allows again. 409: already used or already on a plan. */
export function useStartTrial() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<unknown>('/subscriptions/trial', { method: 'POST', body: {} }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['entitlements'] }); client.invalidateQueries({ queryKey: ['subscription'] }); },
  });
}

/** One feature: whether this plan lacks it, and the server's card for it. */
export function useFeature(feature: string) {
  const q = useEntitlements();
  const e = q.data?.items.find(i => i.feature === feature);
  const locked = !!e && !e.allowed;
  const card = locked && e?.upgrade ? { ...e.upgrade, ...(q.data?.trial?.available && !e.upgrade.trialButton ? { trial: true } : {}) } : undefined;
  return { locked, card };
}

const KEY = 'immerzap_upgrade_dismissed';
const DAY = 24 * 3600_000;
let hidden: Record<string, number> = {};
let loaded = false;
const watchers = new Set<() => void>();
const emit = () => watchers.forEach(w => w());
const load = async () => {
  if (loaded) return;
  loaded = true;
  try { hidden = JSON.parse((await SecureStore.getItemAsync(KEY)) || '{}'); emit(); } catch { /* start clean */ }
};
/** A dismissed card stays away for 24 hours. */
export const dismissUpgrade = (key: string) => {
  hidden = { ...hidden, [key]: Date.now() };
  emit();
  SecureStore.setItemAsync(KEY, JSON.stringify(hidden)).catch(() => {});
};
export const useDismissed = (key: string) => {
  useEffect(() => { void load(); }, []);
  const at = useSyncExternalStore(l => { watchers.add(l); return () => { watchers.delete(l); }; }, () => hidden[key], () => hidden[key]);
  return !!at && Date.now() - at < DAY;
};

/** At most one card per screen visit: the first to ask for a screen holds it until that screen goes away. */
const claims = new Map<string, string>();
export const claim = (screen: string, owner: string) => { const c = claims.get(screen); if (c && c !== owner) return false; claims.set(screen, owner); return true; };
export const release = (screen: string, owner: string) => { if (claims.get(screen) === owner) claims.delete(screen); };

/** A locked feature's card, or undefined when it is allowed, unknown, or the card should not show again yet. */
export function useUpgradeFor(feature: string): UpgradeCardData | undefined {
  const q = useEntitlements();
  const e = q.data?.items.find(i => i.feature === feature);
  return e && !e.allowed ? e.upgrade : undefined;
}
