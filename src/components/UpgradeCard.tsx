/** The server's upgrade card, drawn as sent: title, body, one button to the plans screen, and a way to dismiss it. */
import { useEffect, useId, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePathname } from 'expo-router';
import { appRoute } from '@/api/navigation';
import { claim, dismissUpgrade, release, useDismissed, useUpgradeFor, type UpgradeCardData } from '@/api/entitlements';
import { go } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { colors, radius, sizes, spacing } from '@/theme/tokens';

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

function Body({ card, onDismiss }: { card: UpgradeCardData; onDismiss?: () => void }) {
  return (
    <View style={{ gap: 4 }}>
      <View style={styles.row}>
        <Text style={styles.title}>{card.title}</Text>
        {onDismiss ? <Pressable accessibilityRole="button" accessibilityLabel={tr('Dismiss')} hitSlop={10} onPress={onDismiss}><Text style={styles.x}>✕</Text></Pressable> : null}
      </View>
      {card.body ? <Text style={styles.body}>{card.body}</Text> : null}
      <Pressable accessibilityRole="button" style={styles.btn} onPress={() => open(card)}><Text style={styles.btnText}>{card.button ?? tr('See plans')}</Text></Pressable>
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

const styles = StyleSheet.create({
  box: { gap: spacing.s, borderWidth: 1, borderColor: colors.brand, backgroundColor: `${colors.brand}14`, borderRadius: radius.lg, padding: spacing.m },
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.s },
  title: { color: colors.text, fontWeight: '800', fontSize: sizes.m, flexShrink: 1 },
  x: { color: colors.textMuted, fontSize: sizes.m },
  body: { color: colors.textMuted, fontSize: sizes.s },
  btn: { alignSelf: 'flex-start', backgroundColor: colors.brand, borderRadius: radius.md, paddingHorizontal: spacing.l, paddingVertical: spacing.s + 2, marginTop: 4 },
  btnText: { color: colors.text, fontWeight: '800', fontSize: sizes.s },
});
