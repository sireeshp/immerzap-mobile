/** Match side-games the server runs: What-If and scenario challenges, Parallel (beat the ghost over) and analysis depth.
 *  Each draws nothing when the server has no such thing for the match (404, or an empty answer), so a sport or region without it shows no gap.
 *  Field names follow the backend's code (scenarios.py, parallel.py, analysis_depth.py); anything missing is simply left out. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '@/api/http';
import { Button, Muted, Problem, requireSignIn } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc } from '@/social/api';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : undefined);
const arr = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);

const useOptional = <T,>(key: unknown[], path: string, on: boolean, poll?: number) =>
  useQuery({ queryKey: key, enabled: on, retry: false, refetchInterval: poll, queryFn: () => api<T>(path) });

/* ---------------- What-If and scenario challenges ---------------- */
export interface Challenge {
  challengeId: string; kind?: string; status: string; question?: string; open?: boolean; secondsLeft?: number; answered?: number;
  options?: { id: string; label: string }[]; story?: string;
  reveal?: { answer: string; actual?: Row; optionCounts?: Record<string, number>; correctPct?: number };
  you?: { answered: boolean; option: string | null; correct: boolean | null; points: number | null };
}
export interface Scenarios { current: Challenge | null; recent: Challenge[]; whatIf?: { current: Challenge | null; recent: Challenge[] } }
const inMinutes = (s?: number) => (s == null ? '' : s >= 60 ? `${Math.ceil(s / 60)} min left` : `${s}s left`);

function ChallengeCard({ c, title, matchId }: { c: Challenge; title: string; matchId: string }) {
  const client = useQueryClient();
  const { signedIn } = useSession();
  const after = () => client.invalidateQueries({ queryKey: ['scenarios', matchId] });
  const answer = useMutation({ mutationFn: (option: string) => api(`/scenarios/${enc(c.challengeId)}/answer`, { body: { option } }), onSuccess: after });
  const reveal = useMutation({ mutationFn: () => api(`/scenarios/${enc(c.challengeId)}/reveal`, { body: {} }), onSuccess: after });
  const revealed = c.status === 'revealed';
  const mine = c.you?.option ?? null;
  return (
    <View style={styles.card}>
      <View style={styles.between}><Text style={styles.h}>{title}</Text>{c.open ? <Text style={styles.small}>{inMinutes(c.secondsLeft)}</Text> : null}</View>
      {c.story ? <Muted>{c.story}</Muted> : null}
      <Text style={styles.t}>{c.question}</Text>
      {(c.options ?? []).map(o => {
        const picked = mine === o.id;
        const right = revealed && c.reveal?.answer === o.id;
        const count = c.reveal?.optionCounts?.[o.id];
        return (
          <Pressable key={o.id} accessibilityRole="button" accessibilityState={{ selected: picked }} disabled={!c.open || !!mine || answer.isPending}
            style={[styles.opt, picked && styles.on, right && styles.right]} onPress={() => { if (requireSignIn(signedIn)) answer.mutate(o.id); }}>
            <Text style={styles.t}>{o.label}{right ? '  ✓' : ''}</Text>
            {count != null ? <Text style={styles.small}>{count} {tr('picked')}</Text> : null}
          </Pressable>
        );
      })}
      {mine && !revealed ? (
        <>
          <Muted>{tr('Your answer is in. Reveal the real outcome when you are ready.')}</Muted>
          <Button secondary label={tr('REVEAL')} busy={reveal.isPending} onPress={() => reveal.mutate()} />
        </>
      ) : null}
      {revealed ? <Muted>{[c.you?.answered ? (c.you.correct ? `You were right${c.you.points ? ` +${c.you.points} pts` : ''}` : 'Not this time') : null, c.reveal?.correctPct != null ? `${c.reveal.correctPct}% got it` : null].filter(Boolean).join(' · ')}</Muted> : null}
      <Problem error={answer.error ?? reveal.error} />
    </View>
  );
}

export function MatchScenarios({ matchId, on, cricket = false, status }: { matchId: string; on: boolean; cricket?: boolean; status?: string }) {
  const q = useOptional<Scenarios>(['scenarios', matchId], `/scenarios/match/${enc(matchId)}`, on, 15_000);
  const d = q.data;
  const live = status === 'live';
  // Nothing open right now: say what this is and when it opens, so it is never a missing feature.
  const intro = cricket && on && status !== 'finished' ? (
    <View style={{ gap: spacing.xs }} testID="scenarios-intro">
      <Text style={styles.h}>{tr('What-if and Alternate Reality')}</Text>
      <Muted>{tr('At an innings break or a turning point (a dropped catch, a review) you are asked what happened next in a similar past match. Answer, then see the real result. Free, Points only.')}</Muted>
      <Muted>{live ? tr('Nothing is open right now. It appears here at the next break or turning point.') : tr('Opens when the match is live.')}</Muted>
    </View>
  ) : null;
  if (!d) return intro;
  const items: { c: Challenge; title: string }[] = [];
  if (d.whatIf?.current) items.push({ c: d.whatIf.current, title: 'What if…' });
  if (d.current) items.push({ c: d.current, title: 'Scenario challenge' });
  const last = d.whatIf?.recent?.[0] ?? d.recent?.[0];
  if (!items.length && last) items.push({ c: last, title: d.whatIf?.recent?.[0] ? 'What if…' : 'Scenario challenge' });
  if (!items.length) return intro;
  return <View style={{ gap: spacing.s }} testID="scenarios">{items.map(i => <ChallengeCard key={i.c.challengeId} {...i} matchId={matchId} />)}<Muted>{tr('Points only. Simulated scenarios are not real results.')}</Muted></View>;
}

/* ---------------- Parallel: beat the ghost over ---------------- */
export interface Round {
  roundId: string; status: string; over: number; open?: boolean; secondsLeft?: number; story?: string; question?: string; picked?: number;
  rule?: { text?: string }; choices?: string[];
  live?: { overs?: string; score?: string; target?: number | null };
  result?: { ghost?: { runs?: number; wkts?: number }; real?: { runs?: number; wkts?: number }; outcome?: string } & Row;
  pickCounts?: Record<string, number>; correctPct?: number;
  you?: { picked: boolean; choice: string | null; correct: boolean | null; points: number | null };
}
export interface ParallelView { current: Round | null; recent: Round[]; packs?: Row[]; depth?: { upgrade?: Row } }
const CHOICE: Record<string, string> = { beat: 'Beats the ghost', match: 'Matches it', fall_short: 'Falls short' };

export function ParallelCard({ matchId, on }: { matchId: string; on: boolean }) {
  const client = useQueryClient();
  const { signedIn } = useSession();
  const q = useOptional<ParallelView>(['parallel', matchId], `/parallel/match/${enc(matchId)}`, on, 15_000);
  const pick = useMutation({ mutationFn: (v: { id: string; choice: string }) => api(`/parallel/${enc(v.id)}/pick`, { body: { choice: v.choice } }), onSuccess: () => client.invalidateQueries({ queryKey: ['parallel', matchId] }) });
  const buy = useMutation({ mutationFn: (packId: string) => api(`/parallel/packs/${enc(packId)}/buy`, { body: { matchId } }), onSuccess: () => client.invalidateQueries({ queryKey: ['parallel', matchId] }) });
  const d = q.data;
  const r = d?.current ?? null;
  const last = d?.recent?.[0];
  if (!d || (!r && !last && !arr(d.packs).length)) return null;
  return (
    <View style={styles.card} testID="parallel">
      <Text style={styles.h}>{tr('Parallel: beat the ghost')}</Text>
      {r ? (
        <>
          {r.story ? <Muted>{r.story}</Muted> : null}
          <View style={styles.between}><Text style={styles.t}>{r.question}</Text>{r.open ? <Text style={styles.small}>{inMinutes(r.secondsLeft)}</Text> : null}</View>
          <View style={styles.chips}>
            {(r.choices ?? ['beat', 'match', 'fall_short']).map(c => (
              <Pressable key={c} accessibilityRole="button" accessibilityState={{ selected: r.you?.choice === c }} disabled={!r.open || !!r.you?.picked || pick.isPending}
                style={[styles.chip, r.you?.choice === c && styles.on]} onPress={() => { if (requireSignIn(signedIn)) pick.mutate({ id: r.roundId, choice: c }); }}>
                <Text style={styles.chipText}>{CHOICE[c] ?? c}</Text>
              </Pressable>
            ))}
          </View>
          {r.rule?.text ? <Muted>{r.rule.text}</Muted> : null}
        </>
      ) : null}
      {last ? (
        <Muted>{`Last over: ${last.result?.real?.runs ?? '?'}/${last.result?.real?.wkts ?? '?'} against the ghost's ${last.result?.ghost?.runs ?? '?'}/${last.result?.ghost?.wkts ?? '?'}${last.you?.picked ? (last.you.correct ? ' · you were right' : ' · not this time') : ''}`}</Muted>
      ) : null}
      {arr(d.packs).slice(0, 3).map(p => (
        <View key={str(p.packId) ?? str(p.id)} style={styles.between}>
          <View style={{ flex: 1 }}><Text style={styles.t}>{str(p.name)}</Text><Text style={styles.small}>{str(p.description) ?? 'Legend Ghost'}</Text></View>
          {p.owned ? <Text style={styles.small}>{tr('Yours')}</Text> : <Pressable accessibilityRole="button" style={styles.chip} disabled={buy.isPending} onPress={() => { if (requireSignIn(signedIn)) buy.mutate(String(p.packId ?? p.id)); }}><Text style={styles.chipText}>{str(p.priceCredits) ? `${p.priceCredits} Credits` : 'Unlock'}</Text></Pressable>}
        </View>
      ))}
      <Problem error={pick.error ?? buy.error} />
      <Muted>{tr('Points only. Ghost overs come from recorded matches.')}</Muted>
    </View>
  );
}

/* ---------------- Analysis depth ---------------- */
export interface Access {
  level: number; via?: string; notice?: string; credits?: number | null;
  levels: { level: number; name: string; description?: string; unlocked?: boolean; sold?: boolean; priceCredits?: number | null; canUseAllowance?: boolean }[];
  allowance?: { monthly: number; used: number; left: number }; planUpsell?: { text?: string; message?: string } | null;
}

export function AnalysisDepth({ matchId, on }: { matchId: string; on: boolean }) {
  const client = useQueryClient();
  const { signedIn } = useSession();
  const q = useOptional<Access>(['depth', matchId], `/analysis/matches/${enc(matchId)}/access`, on && signedIn);
  const unlock = useMutation({
    mutationFn: (v: { level: number; payWith: string }) => api(`/analysis/matches/${enc(matchId)}/unlock`, { body: v }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['depth', matchId] }); client.invalidateQueries({ queryKey: ['match'] }); },
  });
  const a = q.data;
  if (!a || !a.levels?.length) return null;
  const next = a.levels.find(l => !l.unlocked && l.sold);
  const need402 = unlock.error instanceof ApiError && unlock.error.status === 402;
  return (
    <View style={styles.card} testID="analysis-depth">
      <View style={styles.between}><Text style={styles.h}>{tr('Analysis depth')}</Text><Text style={styles.small}>{tr('Level')} {a.level}</Text></View>
      {a.levels.map(l => (
        <View key={l.level} style={styles.between}>
          <View style={{ flex: 1 }}><Text style={styles.t}>{l.level}. {l.name}{l.unlocked ? '  ✓' : ''}</Text>{l.description ? <Text style={styles.small}>{l.description}</Text> : null}</View>
        </View>
      ))}
      {next ? (
        <View style={styles.chips}>
          {next.canUseAllowance ? <Button label={`USE ONE OF ${a.allowance?.left} INCLUDED`} busy={unlock.isPending} onPress={() => unlock.mutate({ level: next.level, payWith: 'allowance' })} /> : null}
          {next.priceCredits != null ? <Button secondary label={`UNLOCK ${next.name.toUpperCase()} FOR ${next.priceCredits} CREDITS`} busy={unlock.isPending} onPress={() => unlock.mutate({ level: next.level, payWith: 'credits' })} /> : null}
        </View>
      ) : null}
      {a.planUpsell ? <Muted>{a.planUpsell.text ?? a.planUpsell.message ?? ''}</Muted> : null}
      {need402 ? <Muted>{tr('That needs more Credits. Price is shown before you spend.')}</Muted> : <Problem error={unlock.error} />}
      {a.notice ? <Muted>{a.notice}</Muted> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  h: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  t: { color: colors.text, fontSize: sizes.m, fontWeight: '700', flexShrink: 1 },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.s },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: { minHeight: 40, paddingHorizontal: spacing.m, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  chipText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  opt: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  on: { borderColor: colors.predict, backgroundColor: `${colors.predict}33` },
  right: { borderColor: '#31C48D' },
});
