import { MaterialIcons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { useTiers } from '@/billing/plans';
import { Button, go, Loading, Muted, Screen, SignedIn } from '@/components/ui';
import { convertOffer } from '@/offers/api';
import { day } from '@/shop/api';
import { colors, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Sub { planId: string; status: string; currentPeriodEnd?: string | null }
const TRIES = 20;

/** Where Stripe sends you back: wait for the plan to start (the payment is confirmed by Stripe, a moment after you return), then say so. */
function Done() {
  const { plan: planId } = useLocalSearchParams<{ plan?: string }>();
  const client = useQueryClient();
  const tiers = useTiers();
  const [tries, setTries] = useState(0);
  const sub = useQuery({ queryKey: ['subscription'], queryFn: () => api<Sub>('/me/subscription'), refetchInterval: false });
  const s = sub.data;
  const active = !!s && s.status === 'active' && s.planId !== 'free' && (!planId || s.planId === planId);
  const synced = useRef(false);

  useEffect(() => {
    if (active) {
      if (!synced.current) { synced.current = true; refreshAccount().catch(() => undefined); convertOffer(); }
      return;
    }
    if (tries >= TRIES) return;
    const t = setTimeout(() => { client.invalidateQueries({ queryKey: ['subscription'] }); setTries(n => n + 1); }, 2500);
    return () => clearTimeout(t);
  }, [active, tries]);

  const name = tiers.data?.tiers.find(t => t.planId === (s?.planId ?? planId))?.name ?? planId;
  if (active) {
    return (
      <View style={styles.wrap}>
        <MaterialIcons name="check-circle" size={64} color={colors.win} />
        <Text style={styles.title}>{tr('Confirmed')}</Text>
        <Text style={styles.text}>{`${tr('You are on')} ${name}.`}</Text>
        {s?.currentPeriodEnd ? <Muted>{`${tr('Renews')} ${day(s.currentPeriodEnd)}`}</Muted> : null}
        <Button label={tr('GO TO HOME')} onPress={() => go('/')} />
        <Button secondary label={tr('VIEW INVOICES')} onPress={() => go('/account/billing')} />
      </View>
    );
  }
  if (tries < TRIES) {
    return <View style={styles.wrap}><Loading /><Text style={styles.text}>{tr('Confirming your payment…')}</Text></View>;
  }
  return (
    <View style={styles.wrap}>
      <MaterialIcons name="schedule" size={56} color={colors.textMuted} />
      <Text style={styles.title}>{tr('Still confirming')}</Text>
      <Muted>{tr('Some payments take longer to be confirmed. Your plan starts as soon as it is, and you will get a notification.')}</Muted>
      <Button label={tr('CHECK AGAIN')} onPress={() => setTries(0)} />
      <Button secondary label={tr('BILLING AND INVOICES')} onPress={() => go('/account/billing')} />
    </View>
  );
}

export default function CheckoutDone() {
  return <Screen title={tr('Payment')}><SignedIn why={tr('Sign in to see your plan.')}><Done /></SignedIn></Screen>;
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.m, paddingVertical: spacing.xl },
  title: { color: colors.text, fontSize: sizes.xl, ...typography.display },
  text: { color: colors.text, fontSize: sizes.m },
});
