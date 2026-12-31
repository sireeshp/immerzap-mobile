/** One classic: pick eleven from the real squads inside the budget, name a captain and vice-captain, and see the score at once next to the Legend's team. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { useRouteParams } from '@/components/sheetContext';
import { Button, Chip, Heading, Loading, Muted, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Player { playerId: string; name: string; side?: string; team?: string; role?: string; credits: number; career?: Record<string, number | undefined> }
interface Rules { size?: number; budget?: number; maxPerTeam?: number; roles?: Record<string, { min?: number; max?: number }> }
interface Line { label: string; points: number; detail?: string }
interface Scored { name: string; role?: string; points: number; multiplier?: number; pointsCounted?: number; captain?: boolean; viceCaptain?: boolean; lines?: Line[] }
interface Result { points: number; legendPoints: number; percent: number; label: string; reward?: { value?: number; paid?: boolean }; players?: Scored[]; legend?: Scored[]; missed?: { name: string; points?: number }[]; notes?: string[] }
interface Classic { classicId: string; title?: string; players: Player[]; rules?: Rules; played?: boolean; result?: Result | null }

function ResultView({ r }: { r: Result }) {
  const [open, setOpen] = useState<string>('');
  return (
    <View style={{ gap: spacing.m }}>
      <View style={styles.hero}>
        <Text style={styles.big}>{r.label}</Text>
        <Text style={styles.sub}>{`${r.percent}% ${tr('of the Legend')} · ${r.points} / ${r.legendPoints} ${tr('pts')}`}</Text>
        {r.reward?.value ? <Text style={styles.sub}>{r.reward.paid ? `+${r.reward.value} ${tr('Play Points')}` : tr('For fun today: the daily limit for Play Points is used.')}</Text> : null}
      </View>
      {(r.notes ?? []).map((n, i) => <Muted key={i}>{n}</Muted>)}
      <Heading>{tr('Your team')}</Heading>
      {(r.players ?? []).map(p => (
        <Pressable key={p.name} accessibilityRole="button" style={styles.row} onPress={() => setOpen(o => (o === p.name ? '' : p.name))}>
          <View style={styles.between}><Text style={styles.name}>{`${p.name}${p.captain ? ' (C)' : p.viceCaptain ? ' (VC)' : ''}`}</Text><Text style={styles.pts}>{p.pointsCounted ?? p.points}</Text></View>
          {open === p.name ? (p.lines ?? []).map((l, i) => <Text key={i} style={styles.small}>{`${l.label}: ${l.points}${l.detail ? ` · ${l.detail}` : ''}`}</Text>) : null}
        </Pressable>
      ))}
      {r.missed?.length ? <><Heading>{tr('You left out')}</Heading>{r.missed.map(m => <Text key={m.name} style={styles.small}>{`${m.name}${m.points != null ? ` · ${m.points}` : ''}`}</Text>)}</> : null}
      {r.legend?.length ? <><Heading>{tr('The Legend team')}</Heading>{r.legend.map(p => <View key={p.name} style={styles.between}><Text style={styles.small}>{p.name}</Text><Text style={styles.small}>{p.points}</Text></View>)}</> : null}
    </View>
  );
}

function Builder({ c }: { c: Classic }) {
  const client = useQueryClient();
  const rules = c.rules ?? {};
  const size = rules.size ?? 11;
  const [picked, setPicked] = useState<string[]>([]);
  const [captain, setCaptain] = useState<string>();
  const [vice, setVice] = useState<string>();
  const byId = new Map(c.players.map(p => [p.playerId, p]));
  const spent = picked.reduce((a, id) => a + (byId.get(id)?.credits ?? 0), 0);
  const perTeam = (t?: string) => picked.filter(id => byId.get(id)?.team === t).length;
  const budget = rules.budget;
  const toggle = (p: Player) => {
    if (picked.includes(p.playerId)) { setPicked(l => l.filter(x => x !== p.playerId)); if (captain === p.playerId) setCaptain(undefined); if (vice === p.playerId) setVice(undefined); return; }
    if (picked.length >= size) return;
    if (budget != null && spent + p.credits > budget) return;
    if (rules.maxPerTeam && perTeam(p.team) >= rules.maxPerTeam) return;
    setPicked(l => [...l, p.playerId]);
  };
  const play = useMutation({
    mutationFn: () => api<Result>(`/fantasy/classics/${encodeURIComponent(c.classicId)}/entries`, { body: { players: picked, captain, viceCaptain: vice } }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['fantasy', 'classic', c.classicId] }); client.invalidateQueries({ queryKey: ['fantasy', 'classics'] }); client.invalidateQueries({ queryKey: ['points'] }); },
  });
  const ready = picked.length === size && !!captain && !!vice && captain !== vice;
  const roles = [...new Set(c.players.map(p => p.role ?? 'Player'))];
  return (
    <View style={{ gap: spacing.m }}>
      <Muted>{`${tr('Pick')} ${size}. ${budget != null ? `${tr('Budget')} ${budget}. ` : ''}${rules.maxPerTeam ? `${tr('At most')} ${rules.maxPerTeam} ${tr('from one team')}. ` : ''}${tr('The captain scores double and the vice-captain one and a half times.')}`}</Muted>
      <Text style={styles.name}>{`${picked.length} / ${size}${budget != null ? ` · ${spent} / ${budget}` : ''}`}</Text>
      {roles.map(role => (
        <View key={role} style={{ gap: spacing.xs }}>
          <Heading>{role}</Heading>
          {c.players.filter(p => (p.role ?? 'Player') === role).map(p => {
            const on = picked.includes(p.playerId);
            return (
              <View key={p.playerId} style={[styles.row, on && styles.on]}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={styles.between} onPress={() => toggle(p)}>
                  <View style={{ flex: 1 }}><Text style={styles.name}>{p.name}</Text><Text style={styles.small}>{[p.team, ...Object.entries(p.career ?? {}).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`)].filter(Boolean).join(' · ')}</Text></View>
                  <Text style={styles.pts}>{p.credits}</Text>
                </Pressable>
                {on ? <Wrap><Chip label="C" on={captain === p.playerId} onPress={() => { setCaptain(p.playerId); if (vice === p.playerId) setVice(undefined); }} /><Chip label="VC" on={vice === p.playerId} onPress={() => { setVice(p.playerId); if (captain === p.playerId) setCaptain(undefined); }} /></Wrap> : null}
              </View>
            );
          })}
        </View>
      ))}
      <Button label={tr('SEE MY SCORE')} disabled={!ready} busy={play.isPending} onPress={() => play.mutate()} />
      {!ready && picked.length === size ? <Muted>{tr('Choose a captain and a different vice-captain.')}</Muted> : null}
      <Problem error={play.error} />
    </View>
  );
}

function Body() {
  const { id = '' } = useRouteParams<{ id?: string }>();
  const q = useQuery({ queryKey: ['fantasy', 'classic', id], enabled: !!id, retry: false, queryFn: () => api<Classic>(`/fantasy/classics/${encodeURIComponent(id)}`) });
  if (q.isLoading) return <Loading />;
  if (!q.data) return <Problem error={q.error} />;
  return q.data.result ? <ResultView r={q.data.result} /> : <Builder c={q.data} />;
}

export default function ClassicScreen() {
  return <Screen title={tr('Beat the Legend')}><SignedIn why={tr('Sign in to play.')}><Body /></SignedIn></Screen>;
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, alignItems: 'center', gap: spacing.xs },
  big: { color: colors.text, fontSize: sizes.xxl, fontWeight: '800' },
  sub: { color: colors.textMuted, fontSize: sizes.m, fontWeight: '700', textAlign: 'center' },
  row: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: spacing.xs },
  on: { borderColor: colors.brand, backgroundColor: `${colors.brand}22` },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.s },
  name: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  pts: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
});
