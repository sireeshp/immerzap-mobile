/** The server's upgrade card, drawn as sent: title, body, one button to the plans screen, and a way to dismiss it. */
import { useEffect, useId, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname, type Href } from 'expo-router';
import { appRoute } from '@/api/navigation';
import { claim, dismissUpgrade, release, useDismissed, useFeature, useStartTrial, useUpgradeFor, type UpgradeCardData } from '@/api/entitlements';

import { tr } from '@/i18n/tr';
import { colors, radius, sizes, spacing } from '@/theme/tokens';

const go = (path: string) => router.push(path as Href);
const open = (c: UpgradeCardData) => go(appRoute(c.action?.route ?? '/subscriptions') + (c.action?.planId ? `?plan=${encodeURIComponent(c.action.planId)}` : ''));

/** A card that must show (a blocked action's answer): no dismissing, no limits. */
export function UpgradeNotice({ card, message }: { card?: UpgradeCardData; message?: string }) {
  return (
    <View style={styles.box}>
      {message ? <Text style={styles.body}>{message}</Text> : null}
      {card ? <Body card={card} /> : null}
    </View>
  );
}

function Body({ card, onDismiss, onTrial }: { card: UpgradeCardData; onDismiss?: () => void; onTrial?: () => void }) {
  const trial = useStartTrial();
  const offered = !!card.trialButton || card.trial === true || (typeof card.trial === 'object' && !!card.trial);
  const started = trial.isSuccess;
  return (
    <View style={{ gap: 4 }}>
      <View style={styles.row}>
        <Text style={styles.title}>{card.title}</Text>
        {onDismiss ? <Pressable accessibilityRole="button" accessibilityLabel={tr('Dismiss')} hitSlop={10} onPress={onDismiss}><Text style={styles.x}>✕</Text></Pressable> : null}
      </View>
      {card.body ? <Text style={styles.body}>{card.body}</Text> : null}
      {started ? <Text style={styles.body}>{tr('Your free trial has started. Try it again now.')}</Text> : null}
      {trial.error ? <Text style={styles.body}>{(trial.error as Error).message}</Text> : null}
      <View style={styles.row}>
        {offered && !started ? (
          <Pressable accessibilityRole="button" style={styles.btn} disabled={trial.isPending} onPress={() => { const to = card.trialAction?.planId ?? (typeof card.trial === 'object' && card.trial.atCheckout ? (card.trial.planId ?? card.action?.planId) : undefined); if (to) go(`/account/checkout?plan=${encodeURIComponent(to)}`); else trial.mutate(undefined, { onSuccess: () => onTrial?.() }); }}>
            <Text style={styles.btnText}>{trial.isPending ? '…' : card.trialButton ?? tr('Try it free')}</Text>
          </Pressable>
        ) : null}
        {!started ? <Pressable accessibilityRole="button" style={offered ? styles.btn2 : styles.btn} onPress={() => open(card)}><Text style={offered ? styles.btn2Text : styles.btnText}>{card.button ?? tr('See plans')}</Text></Pressable> : null}
      </View>
    </View>
  );
}

/** Shown on a screen when the plan lacks `feature`: once per visit, and not again for a day after it is dismissed. */
export function FeatureUpgrade({ feature, card }: { feature: string; card?: UpgradeCardData }) {
  const fromServer = useUpgradeFor(feature);
  const c = card ?? fromServer;
  const screen = usePathname();
  const owner = useId();
  const gone = useDismissed(feature);
  const [mine, setMine] = useState(false);
  useEffect(() => {
    if (!c || gone) return;
    setMine(claim(screen, owner));
    return () => { release(screen, owner); };
  }, [!!c, gone, screen, owner]);
  if (!c || gone || !mine) return null;
  return <View style={styles.box}><Body card={c} onDismiss={() => dismissUpgrade(feature)} /></View>;
}

/**
 * A button that a plan may lock: it stays visible with a lock, and tapping it opens the server's card (with the free trial when offered)
 * over the page instead of failing. Pass the feature id; `run` is what the button does once it is allowed.
 */
export function useLockedAction(feature: string | undefined) {
  const f = useFeature(feature ?? '');
  const [open, setOpen] = useState(false);
  const locked = !!feature && f.locked;
  const node = open && f.card ? (
    <Modal transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.scrim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessibilityLabel={tr('Close')} />
        <View style={styles.dialog}>
          <Body card={f.card} onDismiss={() => setOpen(false)} onTrial={() => setOpen(false)} />
        </View>
      </View>
    </Modal>
  ) : null;
  return { locked, node, guard: (run: () => void) => () => (locked && f.card ? setOpen(true) : run()) };
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: spacing.l },
  dialog: { width: '100%', maxWidth: 440, backgroundColor: colors.void, borderWidth: 1, borderColor: colors.brand, borderRadius: radius.lg, padding: spacing.l },
  btn2: { alignSelf: 'flex-start', borderWidth: 1, borderColor: colors.brand, borderRadius: radius.md, paddingHorizontal: spacing.l, paddingVertical: spacing.s + 2, marginTop: 4 },
  btn2Text: { color: colors.brand, fontWeight: '800', fontSize: sizes.s },
  box: { gap: spacing.s, borderWidth: 1, borderColor: colors.brand, backgroundColor: `${colors.brand}14`, borderRadius: radius.lg, padding: spacing.m },
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.s, flexWrap: 'wrap' },
  title: { color: colors.text, fontWeight: '800', fontSize: sizes.m, flexShrink: 1 },
  x: { color: colors.textMuted, fontSize: sizes.m },
  body: { color: colors.textMuted, fontSize: sizes.s },
  btn: { alignSelf: 'flex-start', backgroundColor: colors.brand, borderRadius: radius.md, paddingHorizontal: spacing.l, paddingVertical: spacing.s + 2, marginTop: 4 },
  btnText: { color: colors.text, fontWeight: '800', fontSize: sizes.s },
});
