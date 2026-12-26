/** Opened by scanning the code on a computer, TV or headset: shows what is being bet and lets this phone approve or decline it. */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '@/api/http';
import { Button, go, Loading, Muted, Problem, requireSignIn, Screen } from '@/components/ui';
import { cash } from '@/play/cash';
import { decideApproval, refusal, scanApproval, type Approval } from '@/play/quote';
import { useSession } from '@/state/session';
import { useRoomy } from '@/theme/roomy';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export default function ApprovalScreen() {
  const { id, code } = useLocalSearchParams<{ id: string; code?: string }>();
  const { signedIn } = useSession();
  const { gutter } = useRoomy();
  const [approval, setApproval] = useState<Approval>();
  const [error, setError] = useState<unknown>();
  const [outcome, setOutcome] = useState<'approved' | 'declined'>();
  const [kyc, setKyc] = useState(false);
  const [busy, setBusy] = useState(false);
  const scanned = useRef(false);

  useEffect(() => {
    if (!signedIn || !id || !code || id.startsWith('[') || scanned.current) return;
    scanned.current = true;
    scanApproval(id, code).then(setApproval, setError);
  }, [signedIn, id, code]);

  const decide = async (yes: boolean) => {
    if (!id || !code) return;
    setBusy(true); setError(undefined);
    try {
      await decideApproval(id, code, yes);
      setOutcome(yes ? 'approved' : 'declined');
    } catch (e) {
      const r = refusal(e);
      // Identity checks wait for the person to finish verifying.
      if (e instanceof ApiError && e.status === 409 && r.next?.screenId) setKyc(true); else setError(e);
    } finally { setBusy(false); }
  };

  const s = approval?.subject;
  return (
    <Screen title={tr('Approve on this phone')} fill>
      <ScrollView contentContainerStyle={{ padding: gutter, gap: spacing.l }}>
        {!code ? <Muted>{tr('This link has no code. Scan the code on your computer or TV again.')}</Muted> : null}
        {code && !signedIn ? (
          <>
            <Muted>{tr('Sign in to the same account you are using on the other screen.')}</Muted>
            <Button label={tr('SIGN IN')} onPress={() => requireSignIn(false)} />
          </>
        ) : null}
        {code && signedIn && !approval && !error ? <Loading /> : null}
        <Problem error={error} />
        {approval && !outcome ? (
          <View style={styles.card}>
            <Text style={styles.title}>{approval.title ?? 'Confirm on your phone'}</Text>
            {approval.purpose === 'identity_verification' ? <Muted>{tr('Another screen is asking you to confirm who you are.')}</Muted> : null}
            {s ? (
              <>
                <Text style={styles.sel}>{s.selection}</Text>
                <Muted>{[s.market, s.match].filter(Boolean).join(' · ')}</Muted>
                {s.decimalOdds ? <View style={styles.row}><Text style={styles.label}>{tr('Odds')}</Text><Text style={styles.value}>{s.decimalOdds}</Text></View> : null}
                {s.stakeMinor != null ? <View style={styles.row}><Text style={styles.label}>{tr('Stake')}</Text><Text style={styles.value}>{cash(s.stakeMinor, s.currency ?? 'USD')}</Text></View> : null}
              </>
            ) : null}
            {kyc ? <Muted>{tr('Finish your identity check first, then approve.')}</Muted> : null}
            {kyc ? <Button secondary label={tr('CHECK MY ACCOUNT')} onPress={() => go('/betting/eligibility')} /> : null}
            <Button label={tr('APPROVE')} busy={busy} onPress={() => decide(true)} />
            <Button secondary label={tr('DECLINE')} onPress={() => decide(false)} />
          </View>
        ) : null}
        {outcome ? (
          <View style={styles.card}>
            <Text style={styles.title}>{outcome === 'approved' ? 'Approved' : 'Declined'}</Text>
            <Muted>{outcome === 'approved' ? 'Go back to the other screen to finish.' : 'Nothing was bet.'}</Muted>
            <Button secondary label={tr('DONE')} onPress={() => (router.canGoBack() ? router.back() : go('/'))} />
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.m },
  title: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  sel: { color: colors.text, fontSize: sizes.xl, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { color: colors.textMuted, fontSize: sizes.s },
  value: { color: colors.text, fontSize: sizes.m, ...typography.mono },
});
