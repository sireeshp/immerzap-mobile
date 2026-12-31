/** My bets (with cash out), or My picks with their points. The words come from the server's labels. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRoomy } from '@/theme/roomy';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { useAchievements, useCan } from '@/predict/api';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, go, Heading, Loading, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Windowed, Wrap } from '@/components/ui';
import type { Bet } from '@/play/betting';
import { isPredict, resultWords, useExperience, usePredictSummary, type Pick } from '@/play/betMode';
import { tr } from '@/i18n/tr';

const STATUS: Record<string, string> = { pending: colors.warning, correct: '#00C853', missed: colors.live, void: colors.textMuted };

function Picks() {
  const exp = useExperience();
  const { width } = useRoomy();
  const wide = width >= 900;
  const [tab, setTab] = useState<'all' | 'pending' | 'results'>('all');
  const summary = usePredictSummary(true);
  const ach = useAchievements();
  const create = useCan('createPrediction');
  const picks = useQuery({ queryKey: ['predictions', tab], queryFn: () => api<{ items: Pick[] }>(`/predictions${tab === 'all' ? '' : `?status=${tab}`}`), refetchInterval: 15_000 });
  useLeaveIfDisabled(picks.error);
  const s = summary.data;
  const shields = ach.data?.shields ?? [];
  const rail = (
    <View style={{ gap: spacing.m, width: wide ? 340 : '100%' }}>
      {s ? (
        <View style={[styles.box, { borderColor: colors.predict }]}>
          <Text style={styles.small}>{tr('Total points')}</Text>
          <Text style={styles.total}>{s.totalPoints.toLocaleString()} {tr('pts')}</Text>
          <Text style={styles.small}>+{exp.rewardPoints} {tr('pts per correct pick · streak')} {s.streak}</Text>
        </View>
      ) : null}
      {s?.badge ? <View style={styles.box}><Text style={styles.h}>{tr('Badge')}</Text><Text style={styles.badge}>{s.badge.replace(/_/g, ' ').toUpperCase()}</Text></View> : null}
      {s ? (
        <View style={styles.box}>
          <View style={styles.between}><Text style={styles.h}>{tr('Shields')}</Text><Text style={styles.h}>{s.shields}</Text></View>
          <View style={styles.between}>{(shields.length ? shields : Array.from({ length: s.shields })).map((x, i) => <MaterialIcons key={i} name="shield" size={28} color={(x as { color?: string } | undefined)?.color ?? colors.predict} />)}</View>
          <Text style={styles.small}>{tr('A shield protects a missed pick from costing you.')}</Text>
        </View>
      ) : null}
      {create ? <Button label={tr('CREATE A CHALLENGE')} onPress={() => go('/predict/create')} /> : null}
    </View>
  );
  const list = (
    <View style={{ flex: 1, gap: spacing.m }}>
      <Wrap>
        <Chip label={tr('All picks')} on={tab === 'all'} onPress={() => setTab('all')} />
        <Chip label={`Pending${s ? ` ${s.pending}` : ''}`} on={tab === 'pending'} onPress={() => setTab('pending')} />
        <Chip label={`Results${s ? ` ${s.results}` : ''}`} on={tab === 'results'} onPress={() => setTab('results')} />
      </Wrap>
      {picks.isLoading ? <Loading /> : null}
      <Problem error={picks.error} />
      {picks.data && !picks.data.items.length ? (
        <View style={styles.box}><Text style={styles.h}>{exp.labels.emptyHistory}</Text><Muted>{tr('Lock a pick on a live match and it will appear here.')}</Muted></View>
      ) : null}
      {picks.data?.items.length ? (
        <View style={styles.box}>
          {wide ? <View style={styles.tr}><Text style={[styles.th, { flex: 3 }]}>{tr('PICK')}</Text><Text style={[styles.th, { flex: 2 }]}>{tr('STATUS')}</Text><Text style={[styles.th, { flex: 2 }]}>{tr('POINTS')}</Text><Text style={[styles.th, { flex: 1.5 }]}>{tr('SHIELD')}</Text><Text style={[styles.th, { flex: 1 }]} /></View> : null}
          <Windowed items={picks.data.items} noun="picks" gap={0} render={p => {
            const c = STATUS[p.result] ?? colors.textMuted;
            const status = <Text style={[styles.status, { color: c, backgroundColor: `${c}22` }]}>{resultWords(exp.labels, p.result).toUpperCase()}</Text>;
            const pts = <Text style={[styles.pts, p.result === 'correct' && { color: '#00C853' }]}>{p.earn?.locked ? 'For fun · 0 pts' : p.result === 'correct' ? `+${p.pointsEarned} pts` : p.result === 'pending' ? `+${p.rewardPoints} pts if correct` : '0 pts'}</Text>;
            return (
              <View key={p.pickId} style={[styles.tr, !wide && { flexWrap: 'wrap' }]}>
                <View style={{ flex: 3, minWidth: 160 }}><Text style={styles.label}>{p.label}</Text><Text style={styles.small}>{p.match} · {p.market}</Text></View>
                <View style={{ flex: 2 }}>{status}</View>
                <View style={{ flex: 2 }}>{pts}</View>
                <Text style={[styles.small, { flex: 1.5 }]}>{p.shieldUsed ? 'Shield used' : s?.shields ? 'Available' : 'Not used'}</Text>
                <Pressable style={{ flex: 1 }} onPress={() => go(`/match/${encodeURIComponent(p.matchId)}`)} accessibilityRole="button"><Text style={styles.link}>{tr('Details')}</Text></Pressable>
              </View>
            );
          }} />
        </View>
      ) : null}
    </View>
  );
  return wide ? <View style={{ flexDirection: 'row', gap: spacing.l, alignItems: 'flex-start' }}>{list}{rail}</View> : <>{rail}{list}</>;
}

function Bets() {
  const exp = useExperience();
  const client = useQueryClient();
  const bets = useQuery({
    queryKey: ['betting', 'bets'],
    queryFn: () => api<{ items: Bet[] }>('/betting/bets'),
    enabled: exp.mode === 'bet' && !exp.legacy,
    retry: false,
    refetchInterval: 10_000,
  });
  const cashOut = useMutation({
    mutationFn: (id: string) => api(`/betting/bets/${encodeURIComponent(id)}/cashout`, { method: 'POST' }),
    onSettled: () => client.invalidateQueries({ queryKey: ['betting'] }),
  });
  useLeaveIfDisabled(bets.error, cashOut.error);

  // The offer moves with the odds; the server pays the value at the moment it accepts.
  const ask = (b: Bet) => Alert.alert('Cash out?', `About ${money(b.cashOutMinorUnits!, b.currency)}. The final amount can differ.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Cash out', onPress: () => cashOut.mutate(b.betId) },
  ]);

  return (
    <>
      {bets.isLoading ? <Loading /> : null}
      <Problem error={bets.error ?? cashOut.error} />
      {bets.data && !bets.data.items.length ? <Muted>{exp.labels.emptyHistory}</Muted> : null}
      {bets.data ? <Windowed items={bets.data.items} noun="bets" render={b => (
        <Card key={b.betId} title={`${b.status === 'open' ? exp.labels.pending : resultWords(exp.labels, b.status)} · ${money(b.stakeMinorUnits, b.currency)} @ ${b.odds}`}>
          {b.selections.map(s => <Body key={s.selectionId}>{s.match}: {s.label} ({s.market}, {s.status})</Body>)}
          <Muted>
            {b.status === 'open'
              ? `${exp.labels.return} ${money(b.potentialReturnMinorUnits, b.currency)}`
              : `Returned ${money(b.returnMinorUnits, b.currency)}`}
          </Muted>
          {b.cashOutMinorUnits ? (
            <Button secondary label={`CASH OUT ${money(b.cashOutMinorUnits, b.currency)}`} busy={cashOut.isPending} onPress={() => ask(b)} />
          ) : null}
        </Card>
      )} /> : null}
    </>
  );
}

export default function BetsScreen() {
  const exp = useExperience();
  const { gutter } = useRoomy();
  if (isPredict(exp)) {
    return (
      <Screen title={exp.labels.history} fill wide={1100}>
        <ScrollView contentContainerStyle={{ padding: gutter, paddingBottom: 80, maxWidth: 1100, width: '100%', alignSelf: 'center', gap: spacing.m }}>
          <SignedIn why={`Sign in to see ${exp.labels.history.toLowerCase()}.`}><Picks /></SignedIn>
        </ScrollView>
      </Screen>
    );
  }
  return (
    <Screen title={exp.labels.history}>
      <SignedIn why={`Sign in to see ${exp.labels.history.toLowerCase()}.`}><Bets /></SignedIn>
    </Screen>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  h: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  total: { color: colors.text, fontSize: sizes.display, ...typography.mono },
  badge: { color: colors.predict, borderWidth: 1, borderColor: colors.predict, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start', fontSize: sizes.xs, fontWeight: '800' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tr: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, paddingVertical: spacing.s, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  th: { color: colors.textMuted, fontSize: sizes.xs, letterSpacing: 0.8 },
  label: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  status: { alignSelf: 'flex-start', fontSize: sizes.xs, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm, overflow: 'hidden' },
  pts: { color: colors.text, fontSize: sizes.s, ...typography.mono },
  link: { color: colors.brand, fontSize: sizes.s, fontWeight: '700' },
});
