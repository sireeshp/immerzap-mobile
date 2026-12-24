/**
 * The money bet, the way the backend contract has it: ask for a price (a quote that expires), confirm that price,
 * and on a TV, headset or computer have the phone approve it first. The server decides every price and every refusal.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { api, ApiError } from '@/api/http';

export interface Money { amountMinor: number; currency: string; currencyExponent?: number; formatted?: string; includesStake?: boolean }
export interface Quote {
  quoteId: string; status: string; matchId: string; market: string; selection: string; selectionId: string; decimalOdds: string;
  stake: Money; potentialReturn: Money; maxLoss?: Money; expiresAt: string; expiresInSeconds: number;
  requiresConfirmation: boolean; requiresPhoneApproval: boolean; marketVersion?: number;
}
export interface Receipt {
  betId: string; status: string; receiptNumber: string; matchId: string; acceptedAt: string; market: string; selection: string; acceptedOdds: string;
  stake: Money; potentialReturn: Money; settlementStatus: string;
}
export interface Approval {
  approvalId: string; purpose: string; status: 'created' | 'waiting' | 'scanned' | 'processing' | 'approved' | 'declined' | 'expired' | 'cancelled';
  title?: string; description?: string; expiresAt: string; qrImageUrl?: string; qrPayload?: string; statusStream?: string;
  subject?: { match?: string; market?: string; selection?: string; decimalOdds?: string; stakeMinor?: number; currency?: string };
}
export interface Refusal {
  code?: string; message?: string; previousOdds?: string; currentOdds?: string; newQuote?: Quote; canSubmit?: boolean;
  kycStatus?: string; next?: { screenId?: string };
}

/** What the server said went wrong with a quote or a bet, whatever shape the `detail` came in. */
export function refusal(e: unknown): Refusal & { status?: number } {
  if (!(e instanceof ApiError)) return {};
  const d = e.detail && typeof e.detail === 'object' ? (e.detail as Refusal) : {};
  return { ...d, status: e.status, message: d.message ?? e.message };
}

/** The computer, the TV and the headset have no phone to approve on: they are the ones that ask for one. */
export const deviceClass = (): string => (Platform.OS === 'web' ? 'desktop' : Platform.isTV ? 'tv' : 'phone');
const asHeader = { 'X-Device-Class': deviceClass() };

/** A key the server accepts (letters, digits, underscores), kept for as long as the same quote is being confirmed. */
export const newKey = (prefix = 'bet'): string => `${prefix}_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;

export const requestQuote = (selectionId: string, stakeMinor: number, currency: string, marketVersion?: number) =>
  api<Quote>('/betting/quotes', { headers: asHeader, body: { selectionId, stake: { amountMinor: stakeMinor, currency }, ...(marketVersion ? { marketVersion } : {}) } });

export const confirmBet = (quoteId: string, idempotencyKey: string, approvalId?: string) =>
  api<Receipt>('/betting/bets', { headers: asHeader, body: { quoteId, confirmed: true, idempotencyKey, ...(approvalId ? { approvalId } : {}) } });

export const startApproval = (quoteId: string, deviceName: string) =>
  api<Approval>('/approvals', { headers: asHeader, body: { purpose: 'bet_confirmation', quoteId, deviceName } });
export const readApproval = (id: string) => api<Approval>(`/approvals/${encodeURIComponent(id)}`);
export const cancelApproval = (id: string) => api<unknown>(`/approvals/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: {} });
export const scanApproval = (id: string, code: string) => api<Approval>(`/approvals/${encodeURIComponent(id)}/scan`, { body: { code } });
export const decideApproval = (id: string, code: string, yes: boolean) =>
  api<Approval>(`/approvals/${encodeURIComponent(id)}/${yes ? 'approve' : 'decline'}`, { body: { code } });

/** Seconds left until `iso`, counting down each second. */
export function useCountdown(iso?: string): number {
  const left = () => (iso ? Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 1000)) : 0);
  const [n, setN] = useState(left);
  useEffect(() => {
    setN(left());
    const t = setInterval(() => setN(left()), 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iso]);
  return n;
}

/** The last accepted bet stays on screen after the slip empties, until it is dismissed or a new one starts. */
let last: Receipt | null = null;
const watchers = new Set<() => void>();
export const showReceipt = (r: Receipt | null) => { last = r; watchers.forEach(w => w()); };
export const useReceipt = () => useSyncExternalStore(l => { watchers.add(l); return () => { watchers.delete(l); }; }, () => last, () => last);
