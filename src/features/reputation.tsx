/** Proof of skill: your public record built from settled picks, the Verified Analysts, and copying ("tailing") an analyst's open pick on a match. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, go, Heading, Loading, Muted, Problem, Wrap } from '@/components/ui';
import { enc } from '@/social/api';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Seg { key: string; label: string; settled: number; accuracyPercent: number; topPercent?: number | null }
interface CardData {
  userId: string; verified: boolean; topPercent?: number | null; avgOdds?: number | null; note?: string;
  overall: { settled: number; sampleSufficient: boolean; needed: number; accuracyPercent: number | null };
  streak?: { current: number; best: number } | null; badges: { key: string; text: string }[];
  segments: { phase: Seg[]; overBand: Seg[]; marketType: Seg[] };
  tails?: { count: number; pricePoints: number; priceCredits: number } | null;
  requirements: { verifyMinSettled: number; verifyMinAccuracyPercent: number; verifyMinStreak: number };
}
interface Analyst { userId: string; displayName?: string | null; settled: number; accuracyPercent: number; bestStreak: number; tailPricePoints: number; tailPriceCredits: number }
interface AnalystPick { pickId: string; displayName?: string | null; market?: string; label: string; settled: number; accuracyPercent?: number | null; tails: number; youTailed: boolean; pricePoints: number; priceCredits: number }
interface Tail { tailId: string; label: string; market?: string; payWith: string; price: number; result?: string | null; earnedPoints?: number }
const RESULT: Record<string, string> = { pending: 'Open', correct: 'Right', missed: 'Missed', void: 'Void' };

function Bar({ value, max }: { value: number; max: number }) {
  const pct = Math.max(0, Math.min(100, max > 0 ? (value / max) * 100 : 0));
  return <View style={styles.track}><View style={[styles.fill, { width: `${pct}%` }]} /></View>;
}

/** One requirement: what it is, where you are, a bar, and what is left. */
function Req({ title, right, value, max, note }: { title: string; right: string; value: number; max: number; note: string }) {
  return (
    <View style={styles.req}>
      <View style={styles.reqHead}><Text style={styles.reqTitle}>{title}</Text><Text style={styles.reqRight}>{right}</Text></View>
      <Bar value={value} max={max} />
      <Text style={styles.small}>{note}</Text>
    </View>
  );
}

function MyCard() {
  const q = useQuery({ queryKey: ['reputation', 'me'], retry: false, queryFn: () => api<CardData>('/reputation/me') });
  if (q.isLoading) return <Loading />;
  const c = q.data;
  if (!c) return <Problem error={q.error} />;
  const o = c.overall;
  const need = o.settled + o.needed;
  const r = c.requirements;
  const best = c.streak?.best ?? 0;
  const segs = [...c.segments.phase, ...c.segments.marketType];
  const left = Math.max(0, r.verifyMinSettled - o.settled);
  return (
    <>
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <Text style={styles.kicker}>{tr('YOUR RECORD')}</Text>
          <Text style={styles.small}>{c.verified ? tr('Verified Analyst') : o.sampleSufficient ? tr('Public') : tr('Private for now')}</Text>
        </View>
        {o.sampleSufficient ? (
          <>
            <View style={styles.bigRow}><Text style={styles.big}>{`${o.accuracyPercent}%`}</Text><Text style={styles.bigNote}>{`${tr('right over')} ${o.settled} ${tr('settled picks')}${c.topPercent ? ` · ${tr('top')} ${c.topPercent}%` : ''}`}</Text></View>
            {c.streak ? <Text style={styles.small}>{`${tr('Current run')} ${c.streak.current} · ${tr('best run')} ${c.streak.best}${c.avgOdds ? ` · ${tr('average odds')} ${c.avgOdds}` : ''}`}</Text> : null}
            {c.badges.map(b => <Text key={b.key} style={styles.small}>{`\u2605 ${b.text}`}</Text>)}
            {segs.map(sg => <Text key={sg.key} style={styles.small}>{`${sg.label}: ${sg.accuracyPercent}% ${tr('over')} ${sg.settled}${sg.topPercent ? ` · ${tr('top')} ${sg.topPercent}%` : ''}`}</Text>)}
          </>
        ) : (
          <>
            <View style={styles.bigRow}><Text style={styles.big}>{o.settled}</Text><Text style={styles.bigNote}>{`${tr('of')} ${need} ${tr('settled picks to unlock your record')}`}</Text></View>
            <Bar value={o.settled} max={need} />
            <Text style={styles.small}>{`${o.needed} ${tr('more to go. Percentages show once the sample is big enough to mean something.')}`}</Text>
          </>
        )}
        {c.tails ? <Text style={styles.small}>{`${c.tails.count} ${tr('people copied your picks')}. ${tr('A copy costs')} ${c.tails.pricePoints} ${tr('Play Points')} ${tr('or')} ${c.tails.priceCredits} ${tr('Credits')}.`}</Text> : null}
        {c.note ? <Text style={styles.small}>{c.note}</Text> : null}
        <Button label={tr('Make a pick')} onPress={() => go('/predict')} />
      </View>
      {!c.verified ? (
        <View style={{ gap: spacing.s }}>
          <Heading>{tr('Become a Verified Analyst')}</Heading>
          <Muted>{tr('Earned automatically. When all three are met, you get the badge and others can copy your open picks.')}</Muted>
          <View style={styles.reqs}>
            <Req title={`${r.verifyMinSettled} ${tr('settled picks')}`} right={`${o.settled} / ${r.verifyMinSettled}`} value={o.settled} max={r.verifyMinSettled} note={left ? `${left} ${tr('to go')}` : tr('Done')} />
            <Req title={`${r.verifyMinAccuracyPercent}% ${tr('right')}`} right={o.sampleSufficient ? `${o.accuracyPercent}%` : `${tr('After')} ${need} ${tr('picks')}`}
              value={o.sampleSufficient ? o.accuracyPercent ?? 0 : 0} max={r.verifyMinAccuracyPercent}
              note={o.sampleSufficient ? (o.accuracyPercent ?? 0) >= r.verifyMinAccuracyPercent ? tr('Done') : tr('Keep your hit rate up') : `${tr('Your hit rate appears once you have')} ${need} ${tr('settled picks.')}`} />
            <Req title={`${tr('Best run of')} ${r.verifyMinStreak} ${tr('right')}`} right={`${Math.min(best, r.verifyMinStreak)} / ${r.verifyMinStreak}`} value={best} max={r.verifyMinStreak}
              note={best >= r.verifyMinStreak ? tr('Done') : `${r.verifyMinStreak - best} ${tr('more in a row')}`} />
          </View>
        </View>
      ) : null}
    </>
  );
}

function Analysts() {
  const q = useQuery({ queryKey: ['reputation', 'analysts'], retry: false, queryFn: () => api<{ items: Analyst[] }>('/reputation/analysts?limit=20') });
  const [sample, setSample] = useState(false);
  if (q.isLoading) return <Loading />;
  if (!q.data) return <Problem error={q.error} />;
  const SAMPLE: Analyst[] = [{ userId: 's1', displayName: 'Sample analyst', settled: 120, accuracyPercent: 63, bestStreak: 9, tailPricePoints: 50, tailPriceCredits: 1 }];
  return (
    <View style={{ gap: spacing.s }}>
      <Heading>{tr('Verified analysts')}</Heading>
      <Muted>{tr('Ranked by accuracy adjusted for pick count, so a lucky short run cannot top the list.')}</Muted>
      {!q.data.items.length ? (
        <View style={styles.empty}>
          <Text style={styles.reqTitle}>{tr('No one has earned the badge yet')}</Text>
          <Muted>{tr('Be among the first. Once an analyst is verified, you can copy their open picks with Play Points.')}</Muted>
          <Text style={styles.link} onPress={() => setSample(v => !v)}>{sample ? tr('Hide the preview') : tr('See how this will look')}</Text>
          {sample ? SAMPLE.map(a => <Card key={a.userId} title={`1. ${a.displayName}`} detail={`${a.accuracyPercent}% ${tr('right')} \u00B7 ${a.settled} ${tr('picks')} \u00B7 ${tr('best run')} ${a.bestStreak}`} />) : null}
          {sample ? <Text style={styles.small}>{tr('Sample numbers, not a real person.')}</Text> : null}
        </View>
      ) : q.data.items.map((a, i) => <Card key={a.userId} title={`${i + 1}. ${a.displayName ?? tr('A fan')}`} detail={`${a.accuracyPercent}% ${tr('right')} \u00B7 ${a.settled} ${tr('picks')} \u00B7 ${tr('best run')} ${a.bestStreak}`} />)}
    </View>
  );
}

function HowCounted() {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.how}>
      <Pressable accessibilityRole="button" style={styles.howHead} onPress={() => setOpen(v => !v)}>
        <Text style={styles.reqTitle}>{tr('How records are counted')}</Text>
        <Text style={styles.link}>{open ? tr('Hide') : tr('Show')}</Text>
      </Pressable>
      {open ? <Muted>{tr('Your record is built only from your own settled picks. It is public once there are enough of them. Copied picks are excluded. Play Points have no cash value.')}</Muted> : null}
    </View>
  );
}

function MatchPicks({ matchId }: { matchId: string }) {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['reputation', 'picks', matchId], retry: false, refetchInterval: 20_000, queryFn: () => api<{ items: AnalystPick[]; tailEnabled: boolean }>(`/reputation/matches/${enc(matchId)}/picks`) });
  const tail = useMutation({
    mutationFn: (v: { pickId: string; payWith: 'points' | 'credits' }) => api('/reputation/tails', { body: v }),
    onSuccess: () => { ['reputation', 'points', 'predictions'].forEach(k => client.invalidateQueries({ queryKey: [k] })); },
  });
  if (q.isLoading) return <Loading />;
  if (!q.data) return <Problem error={q.error} />;
  const { items, tailEnabled } = q.data;
  return (
    <View style={{ gap: spacing.s }}>
      <Heading>{tr('Analysts\u2019 picks on this match')}</Heading>
      <Muted>{tr('Copy a Verified Analyst\u2019s open pick before it locks. The copy is your own pick, with your own result. It never counts toward their record or yours.')}</Muted>
      {!items.length ? <Muted>{tr('No Verified Analyst has an open pick on this match. Picks appear here once they lock them in, before the pick closes.')}</Muted> : null}
      {items.map(p => (
        <Card key={p.pickId} title={p.label} detail={`${p.displayName ?? tr('An analyst')}${p.accuracyPercent != null ? ` · ${p.accuracyPercent}% ${tr('over')} ${p.settled}` : ''} · ${p.tails} ${tr('copied')}`}>
          {p.market ? <Muted>{p.market}</Muted> : null}
          {p.youTailed ? <Muted>{tr('You copied this pick.')}</Muted> : tailEnabled ? (
            <Wrap>
              <Button label={`${tr('COPY FOR')} ${p.pricePoints} ${tr('POINTS')}`} busy={tail.isPending} onPress={() => tail.mutate({ pickId: p.pickId, payWith: 'points' })} />
              <Button secondary label={`${tr('COPY FOR')} ${p.priceCredits} ${tr('CREDITS')}`} busy={tail.isPending} onPress={() => tail.mutate({ pickId: p.pickId, payWith: 'credits' })} />
            </Wrap>
          ) : <Muted>{tr('Copying is switched off for now.')}</Muted>}
        </Card>
      ))}
      <Problem error={tail.error} />
    </View>
  );
}

function MyTails({ role }: { role: 'follower' | 'analyst' }) {
  const q = useQuery({ queryKey: ['reputation', 'tails', role], retry: false, queryFn: () => api<{ items: Tail[]; count: number; totals?: { points: number; credits: number } }>(`/reputation/tails?role=${role}&limit=10`) });
  const d = q.data;
  if (!d?.items.length) return null;
  return (
    <View style={{ gap: spacing.s }}>
      <Heading>{role === 'follower' ? tr('Picks you copied') : tr('Copies of your picks')}</Heading>
      {role === 'analyst' && d.totals ? <Muted>{`${tr('Earned')} ${d.totals.points} ${tr('Play Points')}${d.totals.credits ? ` ${tr('and')} ${d.totals.credits} ${tr('Credits spent by others')}` : ''}.`}</Muted> : null}
      {d.items.map(t => <Muted key={t.tailId}>{`${t.label}${t.market ? ` · ${t.market}` : ''} · ${tr(RESULT[t.result ?? 'pending'] ?? 'Open')}${role === 'analyst' ? ` · +${t.earnedPoints ?? 0}` : ` · ${t.price} ${t.payWith}`}`}</Muted>)}
    </View>
  );
}

export default function Reputation({ matchId }: FeatureProps) {
  const me = useQuery({ queryKey: ['reputation', 'me'], retry: false, queryFn: () => api<CardData>('/reputation/me') });
  return (
    <View style={{ gap: spacing.l }}>
      <MyCard />
      {matchId ? <MatchPicks matchId={matchId} /> : null}
      <MyTails role="follower" />
      {me.data?.verified ? <MyTails role="analyst" /> : null}
      <Analysts />
      <HowCounted />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.l, gap: spacing.m },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kicker: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 1.5 },
  bigRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.m, flexWrap: 'wrap' },
  big: { color: colors.text, fontSize: 56, lineHeight: 60, fontWeight: '800' },
  bigNote: { color: colors.textMuted, fontSize: sizes.m, flexShrink: 1, paddingBottom: 8 },
  small: { color: colors.textMuted, fontSize: sizes.s, lineHeight: 20 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.brand },
  reqs: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  req: { padding: spacing.m, gap: spacing.s, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  reqHead: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.m },
  reqTitle: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  reqRight: { color: colors.textMuted, fontSize: sizes.s, fontWeight: '600' },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderHi, borderRadius: radius.lg, padding: spacing.l, gap: spacing.s },
  link: { color: colors.brand, fontSize: sizes.m, fontWeight: '700' },
  how: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.m, gap: spacing.s },
  howHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
