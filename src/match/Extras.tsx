/** Predict extras on a match: the market's own view, captain and vice-captain boosts, Power and Flex cards, and what others are picking (with a copy button).
 *  The server sends no response schemas for these yet, so every field is read defensively and a missing one is simply not drawn. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Muted, Problem, Windowed } from '@/components/ui';
import type { Pick } from '@/play/betMode';
import { enc } from '@/social/api';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : undefined);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/* ---------- Market view (information only, source labelled) ---------- */
export interface MarketChance { homeChance?: number; awayChance?: number; drawChance?: number; source?: string; asOf?: string; note?: string }
export const useMarketView = (matchId: string, on = true) =>
  useQuery({ queryKey: ['market-view', matchId], enabled: on && !!matchId, staleTime: 60_000, retry: false, queryFn: () => api<{ market: MarketChance | null }>(`/sports/matches/${enc(matchId)}/market`) });

export function MarketView({ matchId, home, away, on }: { matchId: string; home: string; away: string; on: boolean }) {
  const m = useMarketView(matchId, on).data?.market;
  if (!m || (m.homeChance == null && m.awayChance == null)) return null;
  const rows: [string, number | undefined][] = [[home, m.homeChance], ['Draw', m.drawChance], [away, m.awayChance]];
  return (
    <View style={styles.card} testID="market-view">
      <Text style={styles.h}>{tr('Market view')}</Text>
      {rows.filter(([, v]) => v != null).map(([label, v]) => (
        <View key={label} style={{ gap: 3 }}>
          <View style={styles.between}><Text style={styles.t}>{label}</Text><Text style={styles.t}>{Math.round(v!)}%</Text></View>
          <View style={styles.track}><View style={[styles.fill, { width: `${Math.max(2, Math.min(100, v!))}%` }]} /></View>
        </View>
      ))}
      <Muted>{[m.source ? `Source: ${m.source}` : null, m.note ?? 'For information only. Bookmaker margin removed.'].filter(Boolean).join(' · ')}</Muted>
    </View>
  );
}

/* ---------- Captain / vice-captain ---------- */
const ROLES = [['captain', 'Captain 2x'], ['vice', 'Vice 1.5x']] as const;
const roleOf = (p: Pick) => str((p as unknown as Row).boost) ?? str((p as unknown as Row).role) ?? null;

export function BoostChips({ pick, matchId }: { pick: Pick; matchId: string }) {
  const client = useQueryClient();
  const current = roleOf(pick);
  const set = useMutation({
    mutationFn: (role: string | null) => api(`/predictions/${enc(pick.pickId)}/boost`, { method: 'PUT', body: { role } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['predictions'] }),
  });
  if (pick.result !== 'pending') return null;
  return (
    <View style={{ gap: 4 }}>
      <View style={styles.chips}>
        {ROLES.map(([id, label]) => {
          const on = current === id;
          return (
            <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${label} for ${pick.label}`} style={[styles.chip, on && styles.chipOn]} disabled={set.isPending} onPress={() => set.mutate(on ? null : id)}>
              <Text style={styles.chipText}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Problem error={set.error} />
    </View>
  );
}

/* ---------- Power / Flex cards ---------- */
interface Tables { minPicks: number; maxPicks: number; minStake: number; maxStake: number; power: Record<string, Record<string, number>>; flex: Record<string, Record<string, number>>; voids?: string }
const useTables = () => useQuery({ queryKey: ['card-tables'], staleTime: 600_000, queryFn: () => api<Tables>('/predictions/cards/tables') });
const useCards = () => useQuery({ queryKey: ['predictions', 'cards'], queryFn: () => api<{ items?: Row[] } | Row[]>('/predictions/cards'), retry: false });
const rowsOf = (d: unknown): Row[] => (Array.isArray(d) ? d : Array.isArray((d as Row | undefined)?.items) ? ((d as Row).items as Row[]) : []);

export function payTable(t: Tables, mode: 'power' | 'flex', legs: number): string[] {
  const row = (mode === 'power' ? t.power : t.flex)[String(legs)] ?? {};
  return Object.entries(row).map(([k, v]) => `${k.replace(/(\d)Correct/, '$1 right').replace('allCorrect', 'All right')}: ${v}x`);
}

export function CardBuilder({ picks, matchId }: { picks: Pick[]; matchId: string }) {
  const tables = useTables().data;
  const cards = useCards();
  const client = useQueryClient();
  const open = picks.filter(p => p.result === 'pending');
  const [chosen, setChosen] = useState<string[]>([]);
  const [mode, setMode] = useState<'power' | 'flex'>('flex');
  const [stake, setStake] = useState<number | null>(null);
  const [show, setShow] = useState(false);
  const make = useMutation({
    mutationFn: () => api('/predictions/cards', { body: { mode, stake: stake ?? tables!.minStake, selectionIds: chosen } }),
    onSuccess: () => { setChosen([]); setShow(false); client.invalidateQueries({ queryKey: ['predictions'] }); },
  });
  const mine = rowsOf(cards.data);
  if (!tables || (open.length < tables.minPicks && !mine.length)) return null;
  const amount = stake ?? tables.minStake;
  const steps = [tables.minStake, Math.round((tables.minStake + tables.maxStake) / 2 / 10) * 10, tables.maxStake];
  const ready = chosen.length >= tables.minPicks && chosen.length <= tables.maxPicks;
  const toggle = (id: string) => setChosen(c => (c.includes(id) ? c.filter(x => x !== id) : c.length < tables.maxPicks ? [...c, id] : c));
  return (
    <View style={styles.card} testID="card-builder">
      <Text style={styles.h}>{tr('Power and Flex cards')}</Text>
      {open.length >= tables.minPicks ? (
        show ? (
          <>
            <Muted>{tr('Chain')} {tables.minPicks} {tr('to')} {tables.maxPicks} {tr('of your picks. The stake comes out now.')}</Muted>
            <View style={styles.chips}>
              {(['flex', 'power'] as const).map(m => (
                <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: mode === m }} style={[styles.chip, mode === m && styles.chipOn]} onPress={() => setMode(m)}>
                  <Text style={styles.chipText}>{m === 'power' ? 'Power: all right pays most' : 'Flex: pays if one or two miss'}</Text>
                </Pressable>
              ))}
            </View>
            <Windowed items={open} step={15} noun="picks" render={p => (
              <Pressable key={p.pickId} accessibilityRole="checkbox" accessibilityState={{ checked: chosen.includes(p.selectionId) }} style={[styles.pickRow, chosen.includes(p.selectionId) && styles.chipOn]} onPress={() => toggle(p.selectionId)}>
                <Text style={styles.t}>{p.label}</Text><Text style={styles.small}>{p.market}</Text>
              </Pressable>
            )} />
            <View style={styles.chips}>
              {steps.map(s => <Pressable key={s} accessibilityRole="button" accessibilityState={{ selected: amount === s }} style={[styles.chip, amount === s && styles.chipOn]} onPress={() => setStake(s)}><Text style={styles.chipText}>{s} {tr('pts')}</Text></Pressable>)}
            </View>
            {ready ? <Muted>{`${chosen.length} picks, ${mode}: ${payTable(tables, mode, chosen.length).join(' · ')}`}</Muted> : <Muted>{chosen.length} {tr('of')} {tables.minPicks}{tr('+ picks chosen')}</Muted>}
            {tables.voids ? <Muted>{tables.voids}</Muted> : null}
            <Problem error={make.error} />
            <Button label={`PLAY CARD FOR ${amount} PTS`} disabled={!ready} busy={make.isPending} onPress={() => make.mutate()} />
          </>
        ) : null
      ) : null}
      {!show && open.length >= tables.minPicks ? <Button secondary label={tr('BUILD A CARD FROM MY PICKS')} onPress={() => setShow(true)} /> : null}
      {mine.slice(0, 5).map((c, i) => (
        <View key={str(c.cardId) ?? str(c.id) ?? i} style={styles.pickRow}>
          <Text style={styles.t}>{`${(str(c.mode) ?? 'card')[0].toUpperCase()}${(str(c.mode) ?? 'card').slice(1)} card`}{num(c.stake) != null ? ` · ${c.stake} pts` : ''}</Text>
          <Text style={styles.small}>{[str(c.status), num(c.pointsEarned) != null ? `${c.pointsEarned} pts` : null].filter(Boolean).join(' · ')}</Text>
        </View>
      ))}
    </View>
  );
}

/* ---------- What others are picking ---------- */
const SCOPES = [['friends', 'Friends'], ['top', 'Top'], ['all', 'All']] as const;
export function TailFeed({ matchId, on }: { matchId: string; on: boolean }) {
  const [scope, setScope] = useState<'friends' | 'top' | 'all'>('friends');
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['tail', matchId, scope], enabled: on, retry: false, queryFn: () => api<{ items?: Row[] } | Row[]>(`/predictions/matches/${enc(matchId)}/tail?scope=${scope}&limit=10`) });
  const copy = useMutation({ mutationFn: (id: string) => api(`/predictions/${enc(id)}/copy`, { body: {} }), onSuccess: () => client.invalidateQueries({ queryKey: ['predictions'] }) });
  const rows = rowsOf(q.data);
  if (!on) return null;
  return (
    <View style={styles.card} testID="tail-feed">
      <Text style={styles.h}>{tr('What others are picking')}</Text>
      <View style={styles.chips}>
        {SCOPES.map(([id, label]) => <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: scope === id }} style={[styles.chip, scope === id && styles.chipOn]} onPress={() => setScope(id)}><Text style={styles.chipText}>{label}</Text></Pressable>)}
      </View>
      {rows.map((r, i) => {
        const id = str(r.pickId) ?? str(r.id);
        const who = str(r.displayName) ?? str(r.userName) ?? str(r.name) ?? 'A fan';
        return (
          <View key={id ?? i} style={styles.pickRow}>
            <View style={{ flex: 1 }}><Text style={styles.t}>{str(r.label) ?? str(r.selection) ?? 'Pick'}</Text><Text style={styles.small}>{[who, str(r.market)].filter(Boolean).join(' · ')}</Text></View>
            {id ? <Pressable accessibilityRole="button" accessibilityLabel={`Copy ${str(r.label) ?? 'pick'}`} style={styles.chip} disabled={copy.isPending} onPress={() => copy.mutate(id)}><Text style={styles.chipText}>{tr('Copy')}</Text></Pressable> : null}
          </View>
        );
      })}
      {q.data && !rows.length ? <Muted>{tr('No picks to show here yet.')}</Muted> : null}
      <Problem error={copy.error ?? q.error} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  h: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  t: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.ink, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.predict },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: { minHeight: 36, paddingHorizontal: spacing.m, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  chipOn: { borderColor: colors.predict, backgroundColor: `${colors.predict}33` },
  chipText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  pickRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.m, padding: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
});
