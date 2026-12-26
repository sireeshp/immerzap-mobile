/** The selections picked so far. Bet: stake and place. Predict: your pick, shared with friends if you like, locked in. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useRef, useState } from 'react';
import { useNeedsCheck } from '@/api/access';
import { api, ApiError } from '@/api/http';
import { MaterialIcons } from '@expo/vector-icons';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Chip, go, Muted, Problem, Remedy, requireSignIn, useLeaveIfDisabled } from '@/components/ui';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { cash, symbol } from './cash';
import { PeoplePicker, personName, type Person } from '@/social/PeoplePicker';
import { useSession } from '@/state/session';
import { rememberFollowing } from './follow';
import { clearSlip, removeLeg, reprice, useSlip, type Account, type Bet } from './betting';
import { isPredict, useExperience, usePredictSummary, type Pick } from './betMode';
import { QuoteSlip, ReceiptCard } from './QuoteSlip';
import { PickLocked } from './PickLocked';
import { usePlacedPicks, showPicks } from './pickReceipt';
import { useReceipt } from './quote';
import { tr } from '@/i18n/tr';

type Code = { code?: string; newOdds?: { selectionId: string; odds: number }[] };
const codeOf = (e: unknown): Code => (e instanceof ApiError && e.detail && typeof e.detail === 'object' ? (e.detail as Code) : {});

/** A money bet on one selection goes through quotes when the server offers them; several selections, or an older server, keep the earlier slip. */
export function BetSlip({ simulated, matchId }: { simulated?: boolean; matchId?: string }) {
  const exp = useExperience();
  const legs = useSlip();
  const receipt = useReceipt();
  const picks = usePlacedPicks(matchId);
  if (receipt && !legs.length && !isPredict(exp)) return <ReceiptCard />;
  if (picks.length && !legs.length && isPredict(exp)) return <PickLocked matchId={matchId} />;
  const quoted = !isPredict(exp) && !exp.legacy && !!exp.contractEndpoints?.review && legs.length === 1;
  return quoted ? <QuoteSlip leg={legs[0]!} /> : <ClassicSlip simulated={simulated} />;
}

function ClassicSlip({ simulated }: { simulated?: boolean }) {
  const exp = useExperience();
  const legs = useSlip();
  const client = useQueryClient();
  const { signedIn, user } = useSession();
  const predict = isPredict(exp);
  const [stake, setStake] = useState('');
  const [shared, setShared] = useState<Person[]>([]);
  const [shield, setShield] = useState(false);
  const [accept, setAccept] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const unchecked = useNeedsCheck('betting');
  // A retry of the same bet reuses its key, so it cannot be placed twice.
  const key = useRef({ of: '', id: '' });
  const units = Math.round(Number(stake) * 100);
  const limits = useQuery({ queryKey: ['betting', 'account'], queryFn: () => api<Account>('/betting/account'), enabled: signedIn && !predict && !exp.legacy, retry: false }).data;
  const summary = usePredictSummary(signedIn && predict).data;
  const limitsInfo = useQuery({ queryKey: ['betting', 'responsible'], queryFn: () => api<{ dailyDepositMinor: number | null; depositedTodayMinor: number }>('/betting/responsible'), enabled: signedIn && !predict && exp.money }).data;
  const tooFew = units < (limits?.minStake ?? 1);
  const tooMany = !!limits?.maxStake && units > limits.maxStake;
  const tooLong = !!limits?.maxSelections && legs.length > limits.maxSelections;

  const place = useMutation({
    mutationFn: async () => {
      if (predict) {
        const picks: Pick[] = [];
        for (const l of legs) {
          picks.push(await api<Pick>('/predictions', { body: { selectionId: l.selectionId, shareWith: shared.map(p => p.userId), shareCircles: [], useShield: shield, ...(l.lockAt ? { lockAt: l.lockAt } : {}) } }));
        }
        return { picks };
      }
      const of = `${units}:${legs.map(l => l.selectionId).join()}`;
      if (key.current.of !== of) key.current = { of, id: Crypto.randomUUID() };
      const bet = await api<Bet & { reference?: string }>('/betting/bets', {
        body: { selections: legs.map(l => ({ selectionId: l.selectionId, odds: l.odds })), stakeMinorUnits: units, idempotencyKey: key.current.id, ...(accept ? { acceptOddsChange: true } : {}) },
      });
      return { bet };
    },
    onSuccess: r => {
      if (r.picks) showPicks(r.picks);
      rememberFollowing(user?.userId, [...new Set(legs.map(l => l.matchId))]);
      key.current = { of: '', id: '' };
      clearSlip(); setStake(''); setShared([]); setShield(false); setAccept(false); setReviewing(false);
      client.invalidateQueries({ queryKey: ['betting'] });
      client.invalidateQueries({ queryKey: ['predictions'] });
    },
    onError: e => {
      const changed = codeOf(e).newOdds;
      if (changed) { reprice(changed); setAccept(true); }
    },
  });
  useLeaveIfDisabled(place.error);

  const receipt = place.data;
  const tint = predict ? colors.predict : colors.betting;
  const currency = limits?.currency ?? (exp.wallet?.kind === 'cash' ? exp.wallet.currency : 'USD');
  const links = (
    <View style={styles.links}>
      <Pressable onPress={() => go(predict ? '/wellbeing' : '/betting/responsible')}><Text style={styles.link}>{tr('Responsible play')}</Text></Pressable>
      <Pressable onPress={() => Linking.openURL('https://www.begambleaware.org').catch(() => undefined)}><Text style={styles.link}>{tr('Support line, 24 hours')}</Text></Pressable>
    </View>
  );
  const row = (label: string, value: string, big?: boolean) => (
    <View style={styles.row}><Text style={styles.rowLabel}>{label}</Text><Text style={[styles.rowValue, big && { color: tint, fontSize: sizes.xxl }]}>{value}</Text></View>
  );

  if (!legs.length) {
    if (receipt?.picks) {
      return (
        <View style={[styles.panel, { borderColor: tint }]}>
          <Text style={styles.title}>{exp.labels.receiptTitle}</Text>
          {receipt.picks.map(p => <View key={p.pickId} style={styles.leg}><Text style={styles.legTitle}>{p.label}</Text><Text style={styles.legSub}>{p.market} · +{p.rewardPoints} {tr('pts if correct')}{p.early ? ' · Early caller' : ''}</Text></View>)}
          <Pressable style={styles.ghost} onPress={() => go('/betting/bets')}><Text style={styles.ghostText}>{tr('View')} {exp.labels.history}</Text></Pressable>
        </View>
      );
    }
    if (receipt?.bet) {
      const b = receipt.bet;
      return (
        <View style={[styles.panel, { borderColor: tint }]}>
          <Text style={styles.title}>{exp.labels.receiptTitle}</Text>
          {b.reference ? row('Reference', b.reference) : null}
          {row(exp.labels.stake, cash(b.stakeMinorUnits, b.currency))}
          {row('Odds', Number(b.odds).toFixed(2))}
          {row(exp.labels.return, cash(b.potentialReturnMinorUnits, b.currency), true)}
          <Pressable style={styles.ghost} onPress={() => go('/betting/bets')}><Text style={styles.ghostText}>{tr('View in')} {exp.labels.history}</Text></Pressable>
        </View>
      );
    }
    return null;
  }

  const combined = legs.reduce((o, l) => o * l.odds, 1);
  const err = codeOf(place.error);
  const blocked = !predict && exp.state !== 'ok';
  const invalid = !predict && (!(units > 0) || tooFew || tooMany || tooLong || unchecked);
  const oddsMoved = err.code === 'odds_changed';
  const action = predict ? exp.labels.place : reviewing || oddsMoved ? `${exp.labels.place} ${units > 0 ? cash(units, currency) : ''}`.trim() : exp.labels.review;
  const send = () => requireSignIn(signedIn) && place.mutate();
  return (
    <View style={[styles.panel, { borderColor: tint }]}>
      <View style={styles.head}>
        <Text style={styles.title}>{exp.labels.slip}</Text>
        <Text style={[styles.count, { color: tint, backgroundColor: `${tint}22` }]}>{legs.length} {tr('SELECTED')}</Text>
      </View>
      {legs.map(l => (
        <Pressable key={l.selectionId} style={styles.leg} onPress={() => removeLeg(l.selectionId)} accessibilityRole="button" accessibilityLabel={`Remove ${l.label}`}>
          <MaterialIcons name="check-circle" size={22} color={tint} />
          <View style={{ flex: 1 }}>
            <Text style={styles.legTitle}>{l.label}</Text>
            <Text style={styles.legSub} numberOfLines={2}>{l.market} · {l.match}</Text>
          </View>
          {exp.showOdds ? <Text style={styles.legOdds}>{l.odds.toFixed(2)}</Text> : null}
        </Pressable>
      ))}
      {predict ? (
        <>
          {row(exp.labels.return, `+${exp.rewardPoints * legs.length} pts`, true)}
          {signedIn ? (
            <>
              <Chip label={sharing ? 'Hide sharing' : 'Share with friends'} on={sharing} onPress={() => setSharing(v => !v)} />
              {sharing ? <PeoplePicker label={tr('Friends who can see this pick')} picked={shared.map(p => p.userId)} onPick={p => setShared(x => x.some(y => y.userId === p.userId) ? x.filter(y => y.userId !== p.userId) : [...x, p])} /> : null}
              {shared.length ? <Muted>{tr('Sharing with')} {shared.map(personName).join(', ')}</Muted> : null}
              {summary?.shields ? <Chip label={`Use a shield (${summary.shields} left)`} on={shield} onPress={() => setShield(v => !v)} /> : null}
            </>
          ) : null}
        </>
      ) : (
        <>
          {exp.stakeInput ? (
            <>
              <Text style={styles.rowLabel}>{exp.labels.stake}</Text>
              <View style={styles.input}>
                <Text style={styles.currency}>{symbol(currency)}</Text>
                <TextInput value={stake} onChangeText={t => { setStake(t); setReviewing(false); }} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={colors.textDim} style={styles.inputText} accessibilityLabel={exp.labels.stake} />
              </View>
              <View style={styles.presets}>
                {[5, 10, 20, 50].map(n => (
                  <Pressable key={n} style={[styles.preset, Number(stake) === n && { backgroundColor: colors.brand, borderColor: colors.brand }]} onPress={() => { setStake(String(n)); setReviewing(false); }} accessibilityRole="button">
                    <Text style={[styles.presetText, Number(stake) === n && { color: colors.textInverse }]}>{symbol(currency)}{n}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}
          {units > 0 ? row(exp.labels.stake, cash(units, currency)) : null}
          {exp.showOdds ? row('Odds', combined.toFixed(2)) : null}
          {units > 0 ? <><Text style={styles.rowLabel}>{exp.labels.return}</Text><Text style={[styles.big, { color: tint }]}>{cash(Math.round(units * combined), currency)}</Text></> : null}
          {limits?.minStake && limits.maxStake ? <Muted>{exp.labels.stake} {cash(limits.minStake, currency)} {tr('to')} {cash(limits.maxStake, currency)}.</Muted> : null}
          {tooLong ? <Muted>{tr('At most')} {limits!.maxSelections} {tr('selections in one bet.')}</Muted> : null}
          {reviewing ? <Muted>{tr('Odds can change. Returns are not guaranteed.')}</Muted> : null}
        </>
      )}
      {blocked ? (
        <>
          {exp.message ? <Muted>{exp.message}</Muted> : null}
          <Remedy reason={exp.needs} />
          <Button secondary label={tr('CHECK MY ACCOUNT')} onPress={() => go('/betting/eligibility')} />
        </>
      ) : null}
      {predict && /changed/.test(err.code ?? '') ? <Muted>{tr('The points for this pick changed. Check them above, then lock again to accept.')}</Muted> : null}
      {oddsMoved && !predict ? <Muted>{tr('The odds moved. Check the new odds above, then send again to accept them.')}</Muted> : null}
      {err.code === 'suspended' ? <Muted>{tr('This market is suspended. Remove the selection or try later.')}</Muted> : null}
      <Problem error={place.error} />
      <Pressable
        accessibilityRole="button" disabled={blocked || (!predict && invalid) || place.isPending}
        style={[styles.primary, { backgroundColor: tint }, (blocked || (!predict && invalid)) && { opacity: 0.4 }]}
        onPress={() => (predict || reviewing || oddsMoved ? send() : setReviewing(true))}
      >
        <Text style={[styles.primaryText, predict && { color: colors.text }]}>{place.isPending ? '…' : action}</Text>
      </Pressable>
      {reviewing && !predict ? <Pressable style={styles.ghost} onPress={() => setReviewing(false)}><Text style={styles.ghostText}>{tr('Edit')}</Text></Pressable> : null}
      <Pressable style={styles.ghost} onPress={() => { clearSlip(); setReviewing(false); }}><Text style={styles.ghostText}>{tr('Clear selection')}</Text></Pressable>
      {limitsInfo?.dailyDepositMinor ? (
        <View style={styles.limit}>
          <View style={styles.row}><Text style={styles.rowLabel}>{tr('Daily deposit limit')}</Text><Text style={styles.rowValue}>{cash(limitsInfo.depositedTodayMinor, currency)} {tr('of')} {cash(limitsInfo.dailyDepositMinor, currency)}</Text></View>
          <View style={styles.bar}><View style={[styles.barFill, { width: `${Math.min(100, (limitsInfo.depositedTodayMinor / limitsInfo.dailyDepositMinor) * 100)}%` }]} /></View>
        </View>
      ) : null}
      {links}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, padding: spacing.l, gap: spacing.m },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  count: { fontSize: sizes.xs, fontWeight: '800', letterSpacing: 0.6, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
  leg: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, backgroundColor: colors.surfaceHi, borderRadius: radius.md, padding: spacing.m },
  legTitle: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  legSub: { color: colors.textMuted, fontSize: sizes.xs },
  legOdds: { color: colors.text, fontSize: sizes.m, ...typography.mono },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.m },
  rowLabel: { color: colors.textMuted, fontSize: sizes.s },
  rowValue: { color: colors.text, fontSize: sizes.s, ...typography.mono },
  input: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, backgroundColor: colors.void, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.l },
  currency: { color: colors.textMuted, fontSize: sizes.xl, ...typography.mono },
  inputText: { flex: 1, color: colors.text, fontSize: sizes.xl, paddingVertical: spacing.m, ...typography.mono },
  presets: { flexDirection: 'row', gap: spacing.s },
  preset: { flex: 1, alignItems: 'center', paddingVertical: spacing.s + 2, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  presetText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  big: { fontSize: sizes.xxl + 4, ...typography.mono },
  primary: { alignItems: 'center', paddingVertical: spacing.m + 2, borderRadius: radius.md },
  primaryText: { color: colors.textInverse, fontSize: sizes.m, fontWeight: '800' },
  ghost: { alignItems: 'center', paddingVertical: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderHi },
  ghostText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  limit: { backgroundColor: colors.ink, borderRadius: radius.md, padding: spacing.m, gap: spacing.s },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  barFill: { height: 6, backgroundColor: colors.betting },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.l },
  link: { color: colors.brand, fontSize: sizes.xs },
});
