/**
 * Majority Trap daily global challenge: five questions, the same for everyone. Pick your own
 * answer and predict what your friends, your country and the world will pick. Results arrive
 * the next day. The card only appears when the server serves a challenge.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, go, Problem } from '@/components/ui';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';
import { colors, radius, sizes, spacing } from '@/theme/tokens';

type Crowd = 'friends' | 'country' | 'world';
type Answer = { id: string; text: string };
type Pred = { pick?: string; friends?: string; country?: string; world?: string };
type Crowds = Record<Crowd, null | { counts: Record<string, number>; answered: number; majority: string }>;
export interface Daily {
  date: string; state: 'open' | 'waiting' | 'results'; endsAt?: string; resultsAt?: string;
  questions: { id: string; text: string; answers: Answer[] }[];
  mine?: Record<string, Pred>;
  streak?: { days: number; paused?: boolean; week?: { day: string; state: string }[] };
  results?: null | { date: string; read: number; of: number; points: number; questions: { id: string; text: string; answers: Answer[]; mine: Pred; crowds: Crowds; reason?: string }[] };
}
const GAME = 'majority_trap';
const CROWDS: { id: Crowd; label: string; help: string }[] = [
  { id: 'friends', label: 'Friends', help: 'Guess which answer your friends pick most.' },
  { id: 'country', label: 'Country', help: 'Guess which answer your country picks most.' },
  { id: 'world', label: 'World', help: 'Guess which answer the world picks most.' },
];

export const useDaily = (enabled = true) => useQuery({ queryKey: ['mt-daily'], queryFn: () => api<Daily>(`/game-shows/${GAME}/daily`), enabled, retry: false, refetchInterval: 60_000 });

function useCountdown(to?: string) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (!to) return '';
  const secs = Math.max(0, Math.floor((new Date(to).getTime() - now) / 1000));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(secs / 3600))}:${p(Math.floor((secs % 3600) / 60))}:${p(secs % 60)}`;
}

/** The entry card: nothing at all when the server has no challenge. */
export function DailyCard() {
  const q = useDaily();
  if (!q.data) return null;
  const d = q.data;
  const label = d.state === 'open' ? tr('PLAY TODAY’S CHALLENGE') : d.state === 'results' ? tr('SEE YESTERDAY’S RESULTS') : tr('WAITING FOR RESULTS');
  return (
    <View style={s.card}>
      <View style={s.between}><Text style={s.h2}>{tr('DAILY CHALLENGE')}</Text><Text style={s.pill}>5 {tr('questions')}</Text></View>
      <Text style={s.hint}>{tr('Predict three crowds: friends, your country and the world.')}</Text>
      {d.streak ? <Text style={s.hint}>{tr('Streak')}: {d.streak.days} {tr('days')}{d.streak.paused ? ` · ${tr('paused, not reset')}` : ''}</Text> : null}
      <Button label={label} onPress={() => go('/shows/daily')} />
    </View>
  );
}

function Week({ streak }: { streak: NonNullable<Daily['streak']> }) {
  return (
    <View style={s.panel}>
      <View style={s.between}><Text style={s.title}>{tr('STREAK')} · {streak.days} {tr('DAYS')}</Text>{streak.paused ? <Text style={s.hint}>{tr('Paused, not reset')}</Text> : null}</View>
      <View style={s.between}>
        {(streak.week ?? []).map((d, i) => <View key={i} style={[s.day, d.state === 'played' && { backgroundColor: colors.win }, d.state === 'missed' && { borderColor: colors.loss }, d.state === 'paused' && { borderStyle: 'dashed', borderColor: colors.warning }]}><Text style={[s.dayT, d.state === 'played' && { color: colors.textInverse }]}>{d.day}</Text></View>)}
      </View>
      {streak.paused ? <Text style={s.hint}>{tr('A missed day pauses your streak. Play today and it carries on.')}</Text> : null}
    </View>
  );
}

export function DailyScreen() {
  const q = useDaily();
  const client = useQueryClient();
  const d = q.data;
  const [i, setI] = useState(0);
  const [preds, setPreds] = useState<Record<string, Pred>>({});
  const [crowd, setCrowd] = useState<Crowd>('friends');
  const [seeResults, setSeeResults] = useState(false);
  const submit = useMutation({
    mutationFn: () => api<Daily>(`/game-shows/${enc(GAME)}/daily/answer`, { body: { answers: (d?.questions ?? []).map(x => ({ questionId: x.id, ...preds[x.id] })) } }),
    onSuccess: v => client.setQueryData(['mt-daily'], v),
  });
  const left = useCountdown(d?.state === 'waiting' ? d.resultsAt : d?.endsAt);
  if (q.isLoading) return <Text style={s.hint}>{tr('Loading…')}</Text>;
  if (!d) return <><Problem error={q.error} /><Text style={s.hint}>{tr('There is no challenge today.')}</Text></>;

  if (d.state === 'open' && !(seeResults && d.results)) {
    const qs = d.questions;
    const cur = qs[i];
    const p = preds[cur.id] ?? {};
    const done = (x: Pred) => !!(x.pick && x.friends && x.country && x.world);
    const set = (k: keyof Pred, v: string) => setPreds(a => ({ ...a, [cur.id]: { ...a[cur.id], [k]: v } }));
    const all = qs.every(x => done(preds[x.id] ?? {}));
    const rows: { k: keyof Pred; label: string }[] = [{ k: 'pick', label: tr('YOUR PICK') }, { k: 'friends', label: tr('FRIENDS WILL PICK') }, { k: 'country', label: tr('YOUR COUNTRY WILL PICK') }, { k: 'world', label: tr('THE WORLD WILL PICK') }];
    return (
      <View style={s.page}>
        {d.results ? <Button secondary label={tr('SEE YESTERDAY’S RESULTS')} onPress={() => { setSeeResults(true); setI(0); }} /> : null}
        <Text style={s.tag}>{tr('Same 5 questions for everyone')}</Text>
        <Text style={s.h1}>{tr('PREDICT THREE')} <Text style={{ color: colors.win }}>{tr('CROWDS')}</Text></Text>
        <Text style={s.hint}>{tr('Results arrive tomorrow. Free to play. Points have no cash value.')} {left ? `${tr('Closes in')} ${left}` : ''}</Text>
        <View style={s.between}>{qs.map((x, n) => <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={`${tr('Question')} ${n + 1}`} onPress={() => setI(n)} style={[s.step, n === i && { borderColor: colors.win }, done(preds[x.id] ?? {}) && { backgroundColor: colors.win }]}><Text style={[s.dayT, done(preds[x.id] ?? {}) && { color: colors.textInverse }]}>{n + 1}</Text></Pressable>)}</View>
        <Text style={s.q}>{cur.text}</Text>
        {rows.map(r => (
          <View key={r.k} style={s.panel}>
            <Text style={s.title}>{r.label}</Text>
            <View style={s.wrap}>{cur.answers.map((a, n) => <Pressable key={a.id} accessibilityRole="button" accessibilityLabel={`${r.label} ${a.text}`} onPress={() => set(r.k, a.id)} style={[s.chip, p[r.k] === a.id && s.chipOn]}><Text style={[s.bold, p[r.k] === a.id && { color: colors.textInverse }]}>{String.fromCharCode(65 + n)} {a.text}</Text></Pressable>)}</View>
          </View>
        ))}
        <Problem error={submit.error} />
        {i < qs.length - 1 ? <Button label={tr('NEXT QUESTION')} disabled={!done(p)} onPress={() => setI(i + 1)} /> : null}
        <Button label={tr('SUBMIT PREDICTIONS')} disabled={!all} busy={submit.isPending} onPress={() => submit.mutate()} />
        {d.streak ? <Week streak={d.streak} /> : null}
      </View>
    );
  }

  if (d.state === 'waiting' || !d.results) {
    return (
      <View style={s.page}>
        <Text style={s.tag}>{tr('Predictions locked in')}</Text>
        <Text style={s.h1}>{tr('RESULTS IN')}</Text>
        <Text style={s.clock}>{left || '··:··:··'}</Text>
        <Text style={s.hint}>{tr('Come back tomorrow to see how the crowds really picked.')}</Text>
        {d.streak ? <Week streak={d.streak} /> : null}
        <Button secondary label={tr('BACK TO MY GAMES')} onPress={() => go('/shows/results')} />
      </View>
    );
  }

  const r = d.results;
  const cur = r.questions[Math.min(i, r.questions.length - 1)];
  const c = cur.crowds[crowd];
  const mineAns = cur.mine[crowd];
  return (
    <View style={s.page}>
      <Text style={s.tag}>{tr('Yesterday’s set · 5 questions')}</Text>
      <Text style={s.h1}>{tr('YOU READ')} <Text style={{ color: colors.win }}>{r.read} {tr('OF')} {r.of}</Text> {tr('CROWDS')}</Text>
      <Text style={s.score}>+{r.points} <Text style={s.hint}>{tr('points · no cash value')}</Text></Text>
      <View style={s.between}>{r.questions.map((x, n) => <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={`${tr('Question')} ${n + 1}`} onPress={() => setI(n)} style={[s.step, n === i && { borderColor: colors.win }]}><Text style={s.dayT}>{n + 1}</Text></Pressable>)}</View>
      <Text style={s.q}>{cur.text}</Text>
      <View style={s.wrap}>{CROWDS.map(x => <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={x.label} onPress={() => setCrowd(x.id)} style={[s.chip, crowd === x.id && s.chipOn]}><Text style={[s.bold, crowd === x.id && { color: colors.textInverse }]}>{tr(x.label)}</Text></Pressable>)}</View>
      <View style={s.panel}>
        {c ? cur.answers.map(a => (
          <View key={a.id} style={{ gap: 4 }}>
            <View style={s.between}>
              <Text style={s.bold}>{a.text} {c.majority === a.id ? <Text style={s.win}>{tr('MAJORITY')} ✓</Text> : null} {cur.mine.pick === a.id ? <Text style={s.tagB}>{tr('YOUR PICK')}</Text> : null} {mineAns === a.id ? <Text style={s.win}>{tr('YOU GUESSED')}</Text> : null}</Text>
              <Text style={s.bold}>{Math.round(c.counts[a.id] ?? 0)}%</Text>
            </View>
            <View style={s.track}><View style={[s.fill, { width: `${Math.round(c.counts[a.id] ?? 0)}%`, backgroundColor: c.majority === a.id ? colors.win : colors.borderHi }]} /></View>
          </View>
        )) : <Text style={s.hint}>{cur.reason ?? tr('Not enough people have answered yet to show this table.')}</Text>}
        {c ? <Text style={s.hint}>{c.answered} {tr('answered')}. {mineAns && c.majority === mineAns ? tr('You read this crowd: that earns points.') : tr('You did not read this crowd.')}</Text> : null}
      </View>
      {d.streak ? <Week streak={d.streak} /> : null}
      {d.state === 'open' ? <Button label={tr('PLAY TODAY’S CHALLENGE')} onPress={() => { setSeeResults(false); setI(0); }} /> : null}
      <Button secondary label={tr('BACK TO MY GAMES')} onPress={() => go('/shows/results')} />
    </View>
  );
}

const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 430, alignSelf: 'center', gap: spacing.m, padding: spacing.l, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, backgroundColor: colors.surface, padding: spacing.l, gap: 8 },
  panel: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface, padding: spacing.m, gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  h1: { color: colors.text, fontSize: 30, fontWeight: '900' },
  h2: { color: colors.text, fontSize: sizes.xl, fontWeight: '900' },
  q: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  clock: { color: colors.win, fontSize: 40, fontWeight: '900' },
  score: { color: colors.win, fontSize: 34, fontWeight: '900' },
  title: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '900', letterSpacing: 1.4 },
  tag: { color: colors.text, fontSize: sizes.xs, fontWeight: '800', borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.pill, paddingVertical: 3, paddingHorizontal: 10, alignSelf: 'flex-start' },
  tagB: { color: colors.warning, fontSize: sizes.xs, fontWeight: '900' },
  win: { color: colors.win, fontSize: sizes.xs, fontWeight: '900' },
  pill: { color: colors.loss, fontSize: sizes.xs, fontWeight: '800', borderWidth: 1, borderColor: `${colors.loss}88`, borderRadius: radius.pill, paddingVertical: 3, paddingHorizontal: 10 },
  hint: { color: colors.textMuted, fontSize: sizes.s },
  bold: { color: colors.text, fontWeight: '800', fontSize: sizes.m },
  chip: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.pill, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: colors.surface },
  chipOn: { backgroundColor: colors.win, borderColor: colors.win },
  step: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center' },
  day: { width: 34, height: 34, borderRadius: 8, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center' },
  dayT: { color: colors.text, fontWeight: '900' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceHi, overflow: 'hidden' },
  fill: { height: 8 },
});
