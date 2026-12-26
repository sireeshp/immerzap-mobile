/**
 * Phone numbers, and inviting friends. A friend does not need an account to be invited: the server
 * sends them an email or text with this person's code; when they join with a verified number, the inviter earns points.
 * The server decides who counts and how many points; nothing here awards anything.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { api } from '@/api/http';

/** The calling code to start from, by country (the person can change it). */
const DIAL: Record<string, string> = { IN: '+91', US: '+1', CA: '+1', GB: '+44', AE: '+971', AU: '+61', SG: '+65', NZ: '+64', ZA: '+27', SA: '+966', QA: '+974', PK: '+92', BD: '+880', LK: '+94', NP: '+977', MY: '+60', DE: '+49', FR: '+33' };
export const dialFor = (country?: string) => DIAL[(country ?? '').toUpperCase()] ?? '+91';

/** A number in international form (+ and 8 to 15 digits), or null. A leading 0 on the national part is dropped. */
export function toE164(code: string, national: string): string | null {
  const cc = code.replace(/[^\d]/g, '');
  const n = national.replace(/[^\d]/g, '').replace(/^0+/, '');
  const full = `+${cc}${n}`;
  return cc && /^\+[1-9]\d{7,14}$/.test(full) ? full : null;
}
/** What a person typed: an email, or a number (with or without its code). */
export function contactOf(text: string, code: string): { kind: 'email' | 'phone'; value: string } | null {
  const t = text.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t)) return { kind: 'email', value: t.toLowerCase() };
  const phone = t.startsWith('+') ? `+${t.replace(/[^\d]/g, '')}` : toE164(code, t);
  return phone && /^\+[1-9]\d{7,14}$/.test(phone) ? { kind: 'phone', value: phone } : null;
}
export const maskContact = (v: string) => (v.includes('@') ? v.replace(/^(.).*(@.*)$/, '$1***$2') : v.replace(/^(\+\d{2})\d+(\d{2})$/, '$1******$2'));

const REF = 'immerzap_invite_ref';
/** The code on the link someone arrived by, kept until they sign in. */
export const rememberInvite = (code: string) => SecureStore.setItemAsync(REF, code.trim().slice(0, 40)).catch(() => undefined);
export const savedInvite = () => SecureStore.getItemAsync(REF).catch(() => null);
export const forgetInvite = () => SecureStore.deleteItemAsync(REF).catch(() => undefined);

export interface InviteSummary {
  code: string; link: string; pointsPerInvite?: number | { phone?: number; email?: number }; invited?: number; joined?: number; pending?: number;
  welcomePoints?: number; pointsEarned?: number; dailyLimit?: number; remainingToday?: number;
}
export interface Invite { inviteId: string; to: string; channel: 'email' | 'sms' | string; status: 'sent' | 'joined' | 'expired' | string; sentAt?: string; joinedAt?: string; points?: number }
export interface InviteResult { to: string; channel?: string; status: 'sent' | 'already_invited' | 'already_member' | 'invalid' | 'limit' | string; inviteId?: string; person?: { userId: string; displayName?: string | null; handle?: string | null } | null }

export const useInviteSummary = () => useQuery({ queryKey: ['invites', 'summary'], queryFn: () => api<InviteSummary>('/invites/summary'), retry: false });
export const useInvites = () => useQuery({ queryKey: ['invites', 'list'], queryFn: async () => { const r = await api<Invite[] | { items: Invite[] }>('/invites'); return Array.isArray(r) ? r : r.items ?? []; }, retry: false });

export async function sendInvites(contacts: { email?: string; phone?: string }[], extra: { matchId?: string; roomId?: string; kind?: string } = {}) {
  const r = await api<{ items: InviteResult[] }>('/invites', { body: { contacts, ...extra } });
  return r.items ?? [];
}
export const useRefreshInvites = () => { const c = useQueryClient(); return () => c.invalidateQueries({ queryKey: ['invites'] }); };

/** What one invite is worth, as the server says it (a number, or one for each way of joining). */
export function worth(s?: InviteSummary): string {
  const p = s?.pointsPerInvite;
  if (p == null) return '';
  if (typeof p === 'number') return `${p} points`;
  const a = [p.phone && `${p.phone} when they join with a verified phone`, p.email && `${p.email} with a verified email`].filter(Boolean);
  return a.join(', ');
}

/** Who invited this person and what they get, for the welcome line before they have an account. */
export const useInviter = (code?: string | null) => useQuery({
  queryKey: ['invites', 'code', code], enabled: !!code, retry: false, staleTime: 300_000,
  queryFn: () => api<{ code: string; inviterName?: string; welcomePoints?: number }>(`/invites/code/${encodeURIComponent(code!)}`),
});
