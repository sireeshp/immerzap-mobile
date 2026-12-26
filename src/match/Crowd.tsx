/** Around a live match: the "match your TV" delay, fan billboards, where the crowd stands, and Verified Analysts' picks you can tail. Each draws nothing when the server has none. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Muted, Problem } from '@/components/ui';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import type { MatchExperience } from './api';
import { tr } from '@/i18n/tr';

/* ---------- Match your TV ---------- */
const PRESETS = [0, 10, 20, 30, 45, 60];

/** The match as it was `delay` seconds ago, for the score line only; prices and lock times stay live. */
type Past = { score?: { home?: number; away?: number }; clock?: string; summary?: string; battingSide?: 'home' | 'away'; wickets?: number; legalBalls?: number; oversDisplay?: string; currentRunRate?: number; target?: number; runsRequired?: number; requiredRunRate?: number; ballsRemaining?: number };
export function useDelayedScore(data: MatchExperience | undefined, delay: number) {
  const q = useQuery({
    queryKey: ['match', data?.matchId, 'state', delay],
    enabled: !!data && delay > 0,
    refetchInterval: (data?.realtime?.fallbackRefreshSec ?? 5) * 1000,
    queryFn: () => api<Past>(`/sports/matches/${enc(data!.matchId)}/state?delay=${delay}`),
  });
  if (!data || delay <= 0 || !q.data) return data;
  const s = q.data;
  const runs = s.battingSide ? s.score?.[s.battingSide] : undefined;
  const past = { summary: s.summary, wickets: s.wickets, legalBalls: s.legalBalls, oversDisplay: s.oversDisplay, currentRunRate: s.currentRunRate, target: s.target, runsRequired: s.runsRequired, requiredRunRate: s.requiredRunRate, ballsRemaining: s.ballsRemaining, runs };
  const defined = Object.fromEntries(Object.entries(past).filter(([, v]) => v !== undefined));
  return { ...data, scoreboard: { ...(data.scoreboard ?? {}), ...defined } } as MatchExperience;
}

export function TvDelay({ data, value, onChange }: { data: MatchExperience; value: number; onChange: (n: number) => void }) {
  const c = data.video?.companion;
  const { signedIn } = useSession();
  const save = useMutation({ mutationFn: (seconds: number) => api('/betting/me/stream-delay', { method: 'PUT', body: { seconds } }) });
  const [open, setOpen] = useState(false);
  // Nothing to line the score up with when no video or stream is on offer for this match.
  const hasVideo = !!data.video?.available || !!data.streams?.items?.length;
  if (!c?.enabled || !hasVideo || data.match.status === 'finished') return null;
  const min = c.delay?.min ?? 0, max = c.delay?.max ?? 60;
  const set = (n: number) => { const v = Math.min(max, Math.max(min, n)); onChange(v); if (signedIn) save.mutate(v); };
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.row} onPress={() => setOpen(o => !o)}>
        <Text style={styles.h}>{c.label ?? 'Match your TV'}</Text>
        <Text style={styles.small}>{value ? `${value}s behind` : 'Live'} {open ? '▴' : '▾'}</Text>
      </Pressable>
      {open ? (
        <>
          <View style={styles.chips}>
            <Pressable accessibilityRole="button" accessibilityLabel={tr('1 second less')} style={styles.chip} onPress={() => set(value - 1)}><Text style={styles.chipText}>−1</Text></Pressable>
            {PRESETS.filter(p => p >= min && p <= max).map(p => (
              <Pressable key={p} accessibilityRole="button" accessibilityState={{ selected: value === p }} style={[styles.chip, value === p && styles.on]} onPress={() => set(p)}><Text style={styles.chipText}>{p ? `${p}s` : 'Live'}</Text></Pressable>
            ))}
            <Pressable accessibilityRole="button" accessibilityLabel={tr('1 second more')} style={styles.chip} onPress={() => set(value + 1)}><Text style={styles.chipText}>+1</Text></Pressable>
          </View>
          {c.note ? <Muted>{c.note}</Muted> : null}
        </>
      ) : null}
    </View>
  );
}

/* ---------- Matchday billboards ---------- */
interface Slot { id: string; kind?: string; text: string; imageUrl?: string | null; linkUrl?: string | null; owner?: { displayName?: string | null } }
interface Boards { enabled?: boolean; current?: Slot[]; jumbotron?: { sponsor?: string; imageUrl?: string; ctaUrl?: string; ctaLabel?: string } | null }

export function BillboardTicker({ matchId, on }: { matchId: string; on: boolean }) {
  const q = useQuery({ queryKey: ['billboards', matchId], enabled: on && !!matchId, retry: false, refetchInterval: 30_000, queryFn: () => api<Boards>(`/billboards?matchId=${enc(matchId)}`) });
  const list = q.data?.enabled === false ? [] : q.data?.current ?? [];
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (list.length < 2) return;
    const t = setInterval(() => setAt(n => n + 1), 6000);
    return () => clearInterval(t);
  }, [list.length]);
  const slot = list[at % Math.max(1, list.length)];
  // Each billboard counts one view when it comes up, and a tap when it is opened (the server counts only what is reported).
  useEffect(() => { if (slot?.id) api(`/billboards/${enc(slot.id)}/impression`, { body: {} }).catch(() => undefined); }, [slot?.id]);
  if (!slot) return null;
  const open = () => {
    api(`/billboards/${enc(slot.id)}/click`, { body: {} }).catch(() => undefined);
    if (slot.linkUrl?.startsWith('https://')) WebBrowser.openBrowserAsync(slot.linkUrl).catch(() => undefined);
  };
  return (
    <Pressable accessibilityRole={slot.linkUrl ? 'link' : 'text'} accessibilityLabel={`Matchday billboard: ${slot.text}`} style={styles.ticker} onPress={slot.linkUrl ? open : undefined}>
      <Text style={styles.tag}>{tr('BILLBOARD')}</Text>
      <Text style={styles.tickerText} numberOfLines={2}>{slot.text}</Text>
      {slot.owner?.displayName ? <Text style={styles.small}>{slot.owner.displayName}</Text> : null}
    </Pressable>
  );
}

/* ---------- Where the crowd stands ---------- */
interface CrowdOption { optionId?: string; label: string; sharePercent: number }
interface Crowd { enabled?: boolean; headline?: { text: string } | null; markets?: { marketKey: string; name: string; crowd?: { available?: boolean; participants?: number; options?: CrowdOption[] } | CrowdOption[] }[] }
const optionsOf = (c: Crowd['markets'] extends (infer M)[] | undefined ? M : never): CrowdOption[] => {
  const v = (c as { crowd?: unknown }).crowd;
  if (Array.isArray(v)) return v as CrowdOption[];
  const o = (v as { options?: CrowdOption[]; choices?: CrowdOption[] } | undefined);
  return o?.options ?? o?.choices ?? [];
};

export function CrowdBar({ matchId, on }: { matchId: string; on: boolean }) {
  const { signedIn } = useSession();
  const q = useQuery({ queryKey: ['crowd', matchId], enabled: on && signedIn && !!matchId, retry: false, refetchInterval: 60_000, queryFn: () => api<Crowd>(`/predictions/matches/${enc(matchId)}/crowd`) });
  const m = q.data?.enabled === false ? undefined : q.data?.markets?.find(x => optionsOf(x).length >= 2);
  if (!m) return null;
  return (
    <View style={styles.card} testID="crowd">
      <Text style={styles.h}>{tr('Where the crowd stands')}</Text>
      {q.data?.headline?.text ? <Muted>{q.data.headline.text}</Muted> : null}
      <Text style={styles.small}>{m.name}</Text>
      {optionsOf(m).slice(0, 4).map(o => (
        <View key={o.optionId ?? o.label} style={{ gap: 3 }}>
          <View style={styles.row}><Text style={styles.t}>{o.label}</Text><Text style={styles.t}>{Math.round(o.sharePercent)}%</Text></View>
          <View style={styles.track}><View style={[styles.fill, { width: `${Math.max(2, Math.min(100, o.sharePercent))}%` }]} /></View>
        </View>
      ))}
    </View>
  );
}

/* ---------- Verified Analysts' open picks ---------- */
interface Analyst { pickId: string; displayName?: string | null; market?: string; label?: string; odds?: number; accuracyPercent?: number | null; settled?: number; tails?: number; youTailed?: boolean; pricePoints?: number; priceCredits?: number }

export function AnalystPicks({ matchId, on }: { matchId: string; on: boolean }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['analyst-picks', matchId], enabled: on && signedIn && !!matchId, retry: false, queryFn: () => api<{ items: Analyst[]; tailEnabled?: boolean }>(`/reputation/matches/${enc(matchId)}/picks`) });
  const tail = useMutation({
    mutationFn: (pickId: string) => api('/reputation/tails', { body: { pickId, payWith: 'points' } }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['analyst-picks', matchId] }); client.invalidateQueries({ queryKey: ['predictions'] }); },
  });
  const items = q.data?.items ?? [];
  if (!items.length) return null;
  return (
    <View style={styles.card} testID="analyst-picks">
      <Text style={styles.h}>{tr('Verified analysts')}</Text>
      {items.slice(0, 5).map(a => (
        <View key={a.pickId} style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.t}>{a.label}{a.odds ? `  @ ${a.odds}` : ''}</Text>
            <Text style={styles.small}>{[a.displayName, a.market, a.accuracyPercent != null ? `${a.accuracyPercent}% right over ${a.settled} picks` : null, a.tails ? `${a.tails} tailed` : null].filter(Boolean).join(' · ')}</Text>
          </View>
          {q.data?.tailEnabled && !a.youTailed ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Tail ${a.label}`} style={styles.chip} disabled={tail.isPending} onPress={() => tail.mutate(a.pickId)}>
              <Text style={styles.chipText}>{tr('Tail')}{a.pricePoints ? ` · ${a.pricePoints} pts` : ''}</Text>
            </Pressable>
          ) : a.youTailed ? <Text style={styles.small}>{tr('Tailed')}</Text> : null}
        </View>
      ))}
      <Problem error={tail.error} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: spacing.s },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.m, minHeight: 36 },
  h: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  t: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: { minHeight: 36, paddingHorizontal: spacing.m, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  on: { borderColor: colors.predict, backgroundColor: `${colors.predict}33` },
  chipText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  ticker: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink, padding: spacing.m, gap: 2 },
  tag: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 1 },
  tickerText: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.ink, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.predict },
});
