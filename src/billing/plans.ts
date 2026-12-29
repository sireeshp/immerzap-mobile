/** The plans the server sells, and the few helpers the Plans and Checkout screens share. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import type { Comparison } from '@/components/PlanCompare';
import { money } from '@/components/ui';

export interface Tier {
  planId: string; name: string; price_minor_units: number; currency: string; features: string[];
  monthlyCredits?: number; display?: string; mostPurchased?: boolean; tagline?: string;
}

export const useTiers = () => useQuery({ queryKey: ['tiers'], queryFn: () => api<{ tiers: Tier[]; comparison?: Comparison[] }>('/subscriptions/tiers'), staleTime: 300_000 });

/** "£4.99": what the server shows, or the amount in its currency. */
export const priceOf = (t: Tier): string => t.display || (t.price_minor_units ? money(t.price_minor_units, t.currency) : 'Free');

/** What a plan lists for itself, with "Everything in Plus" kept as its first line. */
export function highlights(t: Tier, max = 8): string[] {
  const inherits = t.features.filter(f => /^everything in /i.test(f));
  const own = t.features.filter(f => !/^everything in /i.test(f));
  const lines = [...inherits, ...own];
  if (t.monthlyCredits) lines.push(`${t.monthlyCredits} AI credits a month`);
  return lines.slice(0, max);
}

export interface TrialState { active: boolean; endsOn: string; willRenewOn?: string | null; cancelAtPeriodEnd?: boolean }

const shortDay = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };

/** Days left in a running trial, never below 0. */
export const trialDaysLeft = (t: TrialState, now = Date.now()) => Math.max(0, Math.ceil((new Date(t.endsOn).getTime() - now) / 86_400_000));

/** What a person on a free trial needs to know: when it ends and whether they will be charged. */
export function trialLine(t: TrialState): string {
  const end = `Free trial until ${shortDay(t.endsOn)}`;
  if (t.cancelAtPeriodEnd || !t.willRenewOn) return `${end}. You cancelled, so nothing will be charged.`;
  return `${end}. First payment ${shortDay(t.willRenewOn)}. Cancel before then and you pay nothing.`;
}
