/**
 * Bet mode, one selection: stake → price (a quote that expires) → confirm → receipt.
 * A moved price is shown and asked again, never accepted for the person; a computer, TV or headset asks the phone first.
 */
import { MaterialIcons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNeedsCheck } from '@/api/access';
import { api } from '@/api/http';
import { Button, go, Muted, Problem, Remedy, requireSignIn, useLeaveIfDisabled } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { ApprovalPanel } from './ApprovalPanel';
import { rememberFollowing } from './follow';
import { clearSlip, removeLeg, type Account, type Leg } from './betting';
import { useExperience } from './betMode';
import { cash, symbol } from './cash';
import { confirmBet, newKey, refusal, requestQuote, showReceipt, useCountdown, useReceipt, type Quote, type Refusal } from './quote';
import { tr } from '@/i18n/tr';

type Step = 'stake' | 'price' | 'approve';

const WORDS: Record<string, string> = {
  MARKET_SUSPENDED: 'This market is suspended for a moment. Try again shortly.',
  MARKET_CLOSED: 'This market has closed.',
  QUOTE_EXPIRED: 'That price ran out. Get a new one.',
};


export function ReceiptCard() {
  const exp = useExperience();
  const receipt = useReceipt();
  if (!receipt) return null;
  const row = (label: string, value: string, big?: boolean) => (
    <View style={styles.row}><Text style={styles.rowLabel}>{label}</Text><Text style={[styles.rowValue, big && { color: colors.betting, fontSize: sizes.xxl }]}>{value}</Text></View>
  );
  return (
    <View style={[styles.panel, { borderColor: colors.betting }]}>
      <Text style={styles.title}>{exp.labels.receiptTitle}</Text>
      {row('Reference', receipt.receiptNumber)}
      {row('Selection', `${receipt.selection} · ${receipt.market}`)}
      {row(exp.labels.stake, receipt.stake.formatted ?? cash(receipt.stake.amountMinor, receipt.stake.currency))}
      {row('Odds', receipt.acceptedOdds)}
      {row(exp.labels.return, receipt.potentialReturn.formatted ?? cash(receipt.potentialReturn.amountMinor, receipt.potentialReturn.currency), true)}
      <Pressable style={styles.ghost} onPress={() => go('/betting/bets')}><Text style={styles.ghostText}>{tr('View in')} {exp.labels.history}</Text></Pressable>
      <Pressable style={styles.ghost} onPress={() => showReceipt(null)}><Text style={styles.ghostText}>{tr('Done')}</Text></Pressable>
    </View>
  );
}

export function QuoteSlip({ leg }: { leg: Leg }) {
  const exp = useExperience();
  const client = useQueryClient();
  const { signedIn, user } = useSession();
  const unchecked = useNeedsCheck('betting');
  const [stake, setStake] = useState('');
  const [step, setStep] = useState<Step>('stake');
  const [quote, setQuote] = useState<Quote>();
  const [moved, setMoved] = useState<Refusal>();
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  // One key for as long as this quote is being confirmed: asking twice returns the same bet, never a second.
  const key = useRef('');
  const limits = useQuery({ queryKey: ['betting', 'account'], queryFn: () => api<Account>('/betting/account'), enabled: signedIn && exp.mode === 'bet' && !exp.legacy, retry: false }).data;
  const currency = limits?.currency ?? (exp.wallet?.kind === 'cash' ? exp.wallet.currency : 'USD');
  const units = Math.round(Number(stake) * 100);
  const bad = !(units > 0) || units < (limits?.minStake ?? 1) || (!!limits?.maxStake && units > limits.maxStake) || unchecked || exp.state !== 'ok';
  const left = useCountdown(quote?.expiresAt);
  const expired = !!quote && left === 0;
  useLeaveIfDisabled(error);

  const fail = useCallback((e: unknown) => {
    const r = refusal(e);
    if (r.code === 'ODDS_CHANGED' && r.newQuote) { setQuote(r.newQuote); setMoved(r); key.current = ''; setError(undefined); return; }
    if (r.code === 'PHONE_APPROVAL_REQUIRED') { setStep('approve'); return; }
    setError(r.code && WORDS[r.code] ? new Error(WORDS[r.code]) : e);
  }, []);

  const price = async () => {
    if (!requireSignIn(signedIn)) return;
    setBusy(true); setError(undefined); setMoved(undefined); showReceipt(null);
    try { setQuote(await requestQuote(leg.selectionId, units, currency)); key.current = ''; setStep('price'); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const place = async (approvalId?: string) => {
    if (!quote) return;
    if (quote.requiresPhoneApproval && !approvalId) { setStep('approve'); return; }
    setBusy(true); setError(undefined);
    if (!key.current) key.current = newKey();
    try {
      const r = await confirmBet(quote.quoteId, key.current, approvalId);
      showReceipt(r);
      rememberFollowing(user?.userId, [leg.matchId]);
      clearSlip();
      client.invalidateQueries({ queryKey: ['betting'] });
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const approved = useCallback((id: string) => { void place(id); }, [quote]); // eslint-disable-line react-hooks/exhaustive-deps

  const tint = colors.betting;
  const row = (label: string, value: string, big?: boolean) => (
    <View style={styles.row}><Text style={styles.rowLabel}>{label}</Text><Text style={[styles.rowValue, big && { color: tint, fontSize: sizes.xxl }]}>{value}</Text></View>
  );
  const links = (
    <View style={styles.links}>
      <Pressable onPress={() => go('/betting/responsible')}><Text style={styles.link}>{tr('Responsible play')}</Text></Pressable>
      <Pressable onPress={() => Linking.openURL('https://www.begambleaware.org').catch(() => undefined)}><Text style={styles.link}>{tr('Support line, 24 hours')}</Text></Pressable>
    </View>
  );

  if (step === 'approve' && quote) {
    return (
      <View style={[styles.panel, { borderColor: tint }]}>
        <ApprovalPanel quote={quote} onApproved={approved} onBack={() => setStep('price')} />
        <Problem error={error} />
      </View>
    );
  }

  return (
    <View style={[styles.panel, { borderColor: tint }]}>
      <View style={styles.head}>
        <Text style={styles.title}>{exp.labels.slip}</Text>
        <Text style={[styles.count, { color: tint, backgroundColor: `${tint}22` }]}>{tr('1 SELECTED')}</Text>
      </View>
      <Pressable style={styles.leg} onPress={() => { removeLeg(leg.selectionId); }} accessibilityRole="button" accessibilityLabel={`Remove ${leg.label}`}>
        <MaterialIcons name="check-circle" size={22} color={tint} />
        <View style={{ flex: 1 }}>
          <Text style={styles.legTitle}>{leg.label}</Text>
          <Text style={styles.legSub} numberOfLines={2}>{leg.market} · {leg.match}</Text>
        </View>
        <Text style={styles.legOdds}>{quote ? Number(quote.decimalOdds).toFixed(2) : leg.odds.toFixed(2)}</Text>
      </Pressable>

      {step === 'stake' ? (
        <>
          <Text style={styles.rowLabel}>{exp.labels.stake}</Text>
          <View style={styles.input}>
            <Text style={styles.currency}>{symbol(currency)}</Text>
            <TextInput value={stake} onChangeText={setStake} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={colors.textDim} style={styles.inputText} accessibilityLabel={exp.labels.stake} />
          </View>
          <View style={styles.presets}>
            {[5, 10, 20, 50].map(n => (
              <Pressable key={n} style={[styles.preset, Number(stake) === n && { backgroundColor: colors.brand, borderColor: colors.brand }]} onPress={() => setStake(String(n))} accessibilityRole="button">
                <Text style={[styles.presetText, Number(stake) === n && { color: colors.textInverse }]}>{symbol(currency)}{n}</Text>
              </Pressable>
            ))}
          </View>
          {limits?.minStake && limits.maxStake ? <Muted>{exp.labels.stake} {cash(limits.minStake, currency)} {tr('to')} {cash(limits.maxStake, currency)}.</Muted> : null}
        </>
      ) : null}

      {step === 'price' && quote ? (
        <>
          {moved ? <Text style={styles.warn}>{tr('The price moved from')} {moved.previousOdds} {tr('to')} {moved.currentOdds}{tr('. Check it, then confirm again.')}</Text> : null}
          {row(exp.labels.stake, quote.stake.formatted ?? cash(quote.stake.amountMinor, quote.stake.currency))}
          {row('Odds', Number(quote.decimalOdds).toFixed(2))}
          <Text style={styles.rowLabel}>{exp.labels.return}</Text>
          <Text style={[styles.big, { color: tint }]}>{quote.potentialReturn.formatted ?? cash(quote.potentialReturn.amountMinor, quote.potentialReturn.currency)}</Text>
          {quote.maxLoss ? <Muted>{tr('You can lose at most')} {quote.maxLoss.formatted ?? cash(quote.maxLoss.amountMinor, quote.maxLoss.currency)}.</Muted> : null}
          <Text style={[styles.timer, expired && { color: colors.warning }]}>{expired ? 'This price has expired' : `Price held for ${left}s`}</Text>
          {quote.requiresPhoneApproval ? <Muted>{tr('You will confirm this on your phone.')}</Muted> : <Muted>{tr('Odds can change. Returns are not guaranteed.')}</Muted>}
        </>
      ) : null}

      {exp.state !== 'ok' ? (
        <>
          {exp.message ? <Muted>{exp.message}</Muted> : null}
          <Remedy reason={exp.needs} />
          <Button secondary label={tr('CHECK MY ACCOUNT')} onPress={() => go('/betting/eligibility')} />
        </>
      ) : null}
      <Problem error={error} />

      {step === 'stake' ? (
        <Pressable accessibilityRole="button" disabled={bad || busy} style={[styles.primary, { backgroundColor: tint }, (bad || busy) && { opacity: 0.4 }]} onPress={price}>
          <Text style={styles.primaryText}>{busy ? '…' : exp.labels.review}</Text>
        </Pressable>
      ) : null}
      {step === 'price' ? (
        <>
          <Pressable
            accessibilityRole="button" disabled={busy}
            style={[styles.primary, { backgroundColor: tint }, busy && { opacity: 0.4 }]}
            onPress={() => (expired ? void price() : void place())}
          >
            <Text style={styles.primaryText}>{busy ? '…' : expired ? 'Get a new price' : quote?.requiresPhoneApproval ? 'Confirm on my phone' : exp.labels.place}</Text>
          </Pressable>
          <Pressable style={styles.ghost} onPress={() => { setStep('stake'); setQuote(undefined); setMoved(undefined); setError(undefined); }}><Text style={styles.ghostText}>{tr('Change stake')}</Text></Pressable>
        </>
      ) : null}
      <Pressable style={styles.ghost} onPress={() => clearSlip()}><Text style={styles.ghostText}>{tr('Clear selection')}</Text></Pressable>
      {exp.disclosure ? <Muted>{exp.disclosure.text}</Muted> : null}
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
  timer: { color: colors.textMuted, fontSize: sizes.xs, ...typography.mono },
  warn: { color: colors.warning, fontSize: sizes.s, fontWeight: '700' },
  primary: { alignItems: 'center', paddingVertical: spacing.m + 2, borderRadius: radius.md },
  primaryText: { color: colors.textInverse, fontSize: sizes.m, fontWeight: '800' },
  ghost: { alignItems: 'center', paddingVertical: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderHi },
  ghostText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.l },
  link: { color: colors.brand, fontSize: sizes.xs },
});
