/** One quiet line on a screen: what the next plan would give you here. Never a popup, never blocks, easy to dismiss. */
import { useEffect, useId, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePathname } from 'expo-router';
import { appRoute } from '@/api/navigation';
import { claim, release } from '@/api/entitlements';
import { go } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { dismissOffer, mayShow, noteShown, noteTapped, offerEvent, useOfferMemory, useOffers, type Offer, type OfferContext } from './api';

export function OfferSlot(ctx: OfferContext) {
  const feed = useOffers(ctx);
  const memory = useOfferMemory();
  const screen = usePathname();
  const owner = useId();
  const offer = (feed.data?.items ?? []).slice().sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0)).find(o => mayShow(o, feed.data?.caps, memory));
  const [mine, setMine] = useState(false);
  const id = offer?.id;
  useEffect(() => {
    if (!offer) return;
    // Shares the one-card-per-screen rule with the locked-feature cards.
    const ok = claim(screen, owner);
    setMine(ok);
    if (ok) { noteShown(); offerEvent(offer, 'impression', ctx); }
    return () => { release(screen, owner); };
  }, [id, screen, owner]);
  if (!offer || !mine) return null;
  return <Line offer={offer} ctx={ctx} />;
}

function Line({ offer, ctx }: { offer: Offer; ctx: OfferContext }) {
  const price = offer.priceMinorUnits != null && offer.currency
    ? new Intl.NumberFormat(undefined, { style: 'currency', currency: offer.currency, maximumFractionDigits: offer.priceMinorUnits % 100 ? 2 : 0 }).format(offer.priceMinorUnits / 100)
    : undefined;
  return (
    <View style={styles.box} accessibilityRole="summary">
      <Text style={styles.spark}>✦</Text>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.title}>{offer.title}</Text>
        {offer.body ? <Text style={styles.body}>{offer.body}</Text> : null}
        {offer.highlights?.length ? <Text style={styles.body}>{offer.highlights.join(' · ')}</Text> : null}
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => { offerEvent(offer, 'click', ctx); noteTapped(offer, ctx); go(appRoute(offer.action?.route ?? '/subscriptions') + (offer.action?.planId ? `?plan=${encodeURIComponent(offer.action.planId)}` : '')); }}>
          <Text style={styles.link}>{offer.button ?? tr('See plans')}{price ? ` · ${price}` : ''} ›</Text>
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={tr('Not now')} hitSlop={12} onPress={() => dismissOffer(offer, ctx)}><Text style={styles.x}>✕</Text></Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', gap: spacing.s, alignItems: 'flex-start', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.m },
  spark: { color: colors.brand, fontSize: sizes.m },
  title: { color: colors.text, fontWeight: '700', fontSize: sizes.s },
  body: { color: colors.textMuted, fontSize: sizes.xs + 1 },
  link: { color: colors.brand, fontWeight: '800', fontSize: sizes.s, marginTop: 2 },
  x: { color: colors.textDim, fontSize: sizes.s },
});
