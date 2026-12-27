/**
 * Upgrade offers the server picks for the screen the person is on. The server decides what, and why (plan, sport, match phase, balance);
 * the app only keeps it gentle: one offer per screen visit, a gap between offers, a daily cap, and a long pause after repeated dismissals.
 */
import { useQuery } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useSyncExternalStore } from 'react';
import { useSession } from '@/state/session';
import { api } from '@/api/http';

export interface Offer {
  id: string; kind?: string; surface?: string; title: string; body?: string; highlights?: string[]; button?: string;
  action?: { type?: string; route?: string; planId?: string; productId?: string; method?: string };
  priceMinorUnits?: number; currency?: string; dismissForHours?: number; priority?: number; ai?: boolean;
}
export interface OfferFeed { items: Offer[]; caps?: { maxPerSession?: number; minGapMinutes?: number; maxPerDay?: number } }
export interface OfferContext { surface: string; sport?: string; game?: string; matchId?: string; phase?: string; tab?: string }

const KEY = 'immerzap_offers';
const DAY = 24 * 3600_000;
interface Memory { dismissed: Record<string, number>; strikes: number[]; shown: number[] }
let mem: Memory = { dismissed: {}, strikes: [], shown: [] };
let loaded = false;
let session = 0;
let lastShown = 0;
const watchers = new Set<() => void>();
const emit = () => watchers.forEach(w => w());
const save = () => SecureStore.setItemAsync(KEY, JSON.stringify(mem)).catch(() => {});
const load = async () => {
  if (loaded) return;
  loaded = true;
  try { mem = { ...mem, ...JSON.parse((await SecureStore.getItemAsync(KEY)) || '{}') }; emit(); } catch { /* start clean */ }
};
export const useOfferMemory = () => {
  useEffect(() => { void load(); }, []);
  return useSyncExternalStore(l => { watchers.add(l); return () => { watchers.delete(l); }; }, () => mem, () => mem);
};

/** Fire and forget: the server learns what works. */
export const offerEvent = (o: Offer, event: 'impression' | 'click' | 'dismiss', ctx: OfferContext) =>
  void api(`/offers/${encodeURIComponent(o.id)}/events`, { body: { event, surface: ctx.surface, matchId: ctx.matchId } }).catch(() => {});

/** The offer card the person last tapped: a purchase soon after counts as that offer working. */
let tapped: { offer: Offer; ctx: OfferContext; at: number } | null = null;
export const noteTapped = (offer: Offer, ctx: OfferContext) => { tapped = { offer, ctx, at: Date.now() }; };
/** Call after a purchase succeeds; the server then stops showing that offer for a while. */
export function convertOffer() {
  if (!tapped || Date.now() - tapped.at > 60 * 60_000) return;
  const { offer, ctx } = tapped;
  tapped = null;
  api(`/offers/${encodeURIComponent(offer.id)}/events`, { body: { event: 'convert', surface: ctx.surface, matchId: ctx.matchId } }).catch(() => {});
}

export function dismissOffer(o: Offer, ctx: OfferContext) {
  const now = Date.now();
  mem = { ...mem, dismissed: { ...mem.dismissed, [o.id]: now + (o.dismissForHours ?? 24) * 3600_000 }, strikes: [...mem.strikes.filter(t => now - t < 30 * DAY), now] };
  emit(); void save();
  offerEvent(o, 'dismiss', ctx);
}

/** Whether the app may show an offer right now, whatever the server sent. */
export function mayShow(o: Offer, caps: OfferFeed['caps'], m: Memory = mem, now = Date.now()): boolean {
  if ((m.dismissed[o.id] ?? 0) > now) return false;
  // Three dismissals in 30 days: nothing for a week after the last one.
  const recent = m.strikes.filter(t => now - t < 30 * DAY);
  if (recent.length >= 3 && now - recent[recent.length - 1]! < 7 * DAY) return false;
  if (session >= (caps?.maxPerSession ?? 3)) return false;
  if (now - lastShown < (caps?.minGapMinutes ?? 5) * 60_000) return false;
  if (m.shown.filter(t => now - t < DAY).length >= (caps?.maxPerDay ?? 6)) return false;
  return true;
}
export function noteShown() {
  const now = Date.now();
  session++; lastShown = now;
  mem = { ...mem, shown: [...mem.shown.filter(t => now - t < DAY), now] };
  void save();
}

export function useOffers(ctx: OfferContext) {
  const { signedIn } = useSession();
  return useQuery({
    queryKey: ['offers', signedIn, ctx.surface, ctx.sport ?? '', ctx.game ?? '', ctx.matchId ?? '', ctx.phase ?? ''],
    queryFn: () => api<OfferFeed>(`/offers?${Object.entries(ctx).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&')}`),
    // Not built yet, or switched off: no offers, no error shown.
    retry: false, staleTime: 10 * 60_000,
  });
}
