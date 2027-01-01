/** Play points: your balance, the daily bonus, packs to buy, and what came and went. They have no cash value. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { useEffect } from 'react';
import { useDigitalCheckout } from '@/api/access';
import { api } from '@/api/http';
import { Button, Field, go, Heading, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled } from '@/components/ui';
import { openPayment } from '@/shop/api';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Pack { packId: string; name: string; label: string; totalPoints: number; bonusPoints: number; priceMinor: number; currency: string; imageUrl?: string }
interface Points {
  points: number; notice: string; packs: Pack[]; canBuy: boolean; canBuyReason?: string | null;
  daily: { available: boolean; streak: number; nextPoints: number };
  entryTiers?: { points: number; name: string; blurb?: string; canAfford?: boolean }[];
  earnedToday?: number; earnCapToday?: number;
  firstBuyBonus?: boolean; createGamePoints?: number;
  offer?: { packId: string; reason: string; firstBuyDouble?: boolean } | null;
}
interface Row { points: number; reason: string; note?: string; at: string }

const REASON: Record<string, string> = {
  game: 'Game', daily: 'Daily bonus', purchase: 'Bought', creator: 'Your game was played',
  prediction: 'Correct pick', prediction_loss: 'Missed pick', entry: 'Entry', starter: 'Welcome points', refund: 'Refund', invite: 'Invite bonus', invite_welcome: 'Welcome from an invite',
  partner_perk: 'Partner perk', partner_perk_refund: 'Partner perk refund', battlepass: 'Battle pass', gift: 'Gift', hit_or_miss: 'Hit or Miss', live_hand: 'Live hand', live_hand_refund: 'Live hand refund',
  squad_battle: 'Squad battle', survivor: 'Survivor', rivalry: 'Rivalry', momentum_bonus: 'Momentum bonus', momentum_buy: 'Momentum buy', momentum_sell: 'Momentum sell',
  swap_buy: 'Swap buy', swap_sale: 'Swap sale', swap_refund: 'Swap refund', tail: 'Followed a pick', tail_refund: 'Followed pick refund', tail_share: 'Followers bonus',
  merch_design: 'Merch design', merch_design_refund: 'Merch design refund', merch_drop_pledge: 'Merch drop pledge', merch_drop_refund: 'Merch drop refund', backing_pledge: 'Backing', backing_refund: 'Backing refund',
  billboard: 'Billboard', billboard_refund: 'Billboard refund', micro_quest: 'Quick quest', pick_card: 'Pick card', replay_party: 'Replay party', xi_guess: 'Guess the XI', debate: 'Debate', fog: 'Fog of war', parallel: 'Parallel match', scenario: 'Scenario', tactics: 'Tactics',
};
/** A reason the app has no wording for yet still reads as words: underscores become spaces and the first letter is a capital. */
const reasonText = (r: string) => tr(REASON[r] ?? r.replace(/[_-]+/g, ' ').replace(/^./, c => c.toUpperCase()));
const price = (p: Pack) => `${(p.priceMinor / 100).toFixed(2)} ${p.currency}`;

export default function PointsScreen() {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const paid = useDigitalCheckout();
  const points = useQuery({ queryKey: ['points'], queryFn: () => api<Points>('/points'), enabled: signedIn });
  const history = useQuery({ queryKey: ['points-history'], queryFn: () => api<{ items: Row[] }>('/points/history'), enabled: signedIn });
  const reload = () => client.invalidateQueries({ predicate: q => String(q.queryKey[0]).startsWith('points') });
  const daily = useMutation({
    mutationFn: () => api<{ points: number; streak: number; collectables?: { name?: string; title?: string }[] }>('/points/daily', { method: 'POST' }),
    onSuccess: reload,
  });
  const [code, setCode] = useState('');
  const redeem = useMutation({
    mutationFn: () => api<{ credited?: boolean; repeat?: boolean; points?: number; partner?: string; notice?: string }>('/points/redeem', { body: { code: code.trim() } }),
    onSuccess: () => { setCode(''); reload(); },
  });
  const held = useQuery({ queryKey: ['points-held'], queryFn: () => api<{ pointsOnHold?: number }>('/partner-perks/mine'), enabled: signedIn, retry: false });
  const buy = useMutation({
    mutationFn: async (packId: string) => {
      const res = await api<{ checkoutUrl?: string }>(`/points/packs/${encodeURIComponent(packId)}/purchase`, { body: { hosted: true } });
      await openPayment(res.checkoutUrl);
    },
  });
  // The payment page is outside the app: points arrive when it settles, so look again on the way back.
  useEffect(() => {
    const back = AppState.addEventListener('change', s => { if (s === 'active') reload(); });
    return () => back.remove();
  }, []);
  useLeaveIfDisabled(points.error);
  const d = points.data;
  const won = daily.data?.collectables?.map(c => c.title ?? c.name).filter(Boolean);

  const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

  return (
    <Screen
      title={tr('Play points')}
      list={{
        data: signedIn ? history.data?.items ?? [] : [],
        key: (r, i) => `${r.at}-${i}`,
        render: (r, i) => {
          const items = history.data?.items ?? [];
          const first = i === 0 || day(items[i - 1]!.at) !== day(r.at);
          return (
            <View>
              {first ? <Text style={s.day}>{day(r.at)}</Text> : null}
              <View style={s.row}>
                <View style={[s.sign, { backgroundColor: `${r.points >= 0 ? colors.win : colors.loss}22` }]}>
                  <MaterialIcons name={r.points >= 0 ? 'add' : 'remove'} size={18} color={r.points >= 0 ? colors.win : colors.loss} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.rowTitle}>{reasonText(r.reason)}</Text>
                  <Text style={s.small} numberOfLines={2}>{[r.note, time(r.at)].filter(Boolean).join(' · ')}</Text>
                </View>
                <Text style={[s.amount, { color: r.points >= 0 ? colors.win : colors.loss }]}>{`${r.points > 0 ? '+' : ''}${r.points.toLocaleString()}`}</Text>
              </View>
            </View>
          );
        },
        empty: <Muted>{tr('Nothing yet. Play a game to earn points.')}</Muted>,
      }}
    >
      <SignedIn why={tr('Sign in to see your play points.')}>
        {points.isLoading ? <Loading /> : null}
        <Problem error={points.error ?? daily.error ?? buy.error ?? redeem.error} />
        {d ? (
          <View style={{ gap: spacing.l }}>
            <View style={s.hero}>
              <Text style={s.eyebrow}>{tr('YOUR PLAY POINTS')}</Text>
              <Text style={s.balance}>{d.points.toLocaleString()}</Text>
              <Muted>{d.notice}</Muted>
              {held.data?.pointsOnHold ? <Text style={s.small}>{`${held.data.pointsOnHold.toLocaleString()} ${tr('Points on hold')}`}</Text> : null}
              {d.earnCapToday ? (
                <View style={{ gap: 4 }}>
                  <View style={s.track}><View style={[s.fill, { width: `${Math.min(100, ((d.earnedToday ?? 0) / d.earnCapToday) * 100)}%` }]} /></View>
                  <Text style={s.small}>{`${tr('Earned from games today')}: ${(d.earnedToday ?? 0).toLocaleString()} / ${d.earnCapToday.toLocaleString()}`}</Text>
                </View>
              ) : null}
            </View>

            <View style={s.panel}>
              <View style={s.head}><MaterialIcons name="local-fire-department" size={20} color={colors.warning} /><Text style={s.title}>{tr('Daily bonus')}</Text><Text style={s.small}>{`${d.daily.streak} ${tr('day streak')}`}</Text></View>
              <Muted>{d.daily.available ? `${tr('Claim')} ${d.daily.nextPoints} ${tr('points. Keep the streak going for more.')}` : tr('Claimed. Come back tomorrow to keep your streak.')}</Muted>
              <Button label={d.daily.available ? `${tr('CLAIM')} ${d.daily.nextPoints} ${tr('POINTS')}` : tr('CLAIMED TODAY')} disabled={!d.daily.available} busy={daily.isPending} onPress={() => daily.mutate()} />
              {daily.isSuccess ? <Muted>{`${tr('You got')} ${daily.data.points} ${tr('points.')}${won?.length ? ` ${tr('You earned')}: ${won.join(', ')}.` : ''}`}</Muted> : null}
            </View>

            <View style={s.panel}>
              <View style={s.head}><MaterialIcons name="redeem" size={20} color={colors.brand} /><Text style={s.title}>{tr('Redeem a code')}</Text></View>
              <Field value={code} onChangeText={setCode} placeholder={tr('Enter your code')} autoCapitalize="characters" autoCorrect={false} />
              <Button label={tr('REDEEM')} busy={redeem.isPending} disabled={!code.trim()} onPress={() => redeem.mutate()} />
              {redeem.data ? <Muted>{redeem.data.repeat ? tr('You already used this code.') : `${tr('You got')} ${(redeem.data.points ?? 0).toLocaleString()} ${tr('points')}${redeem.data.partner ? ` ${tr('from')} ${redeem.data.partner}` : ''}.`}{redeem.data.notice ? ` ${redeem.data.notice}` : ''}</Muted> : null}
            </View>

            <Heading>{tr('What points do')}</Heading>
            <View style={s.panel}>
              {BENEFITS.map(b => (
                <Pressable key={b.title} accessibilityRole="button" style={s.benefit} onPress={() => go(b.path)}>
                  <View style={[s.sign, { backgroundColor: `${b.color}22` }]}><MaterialIcons name={b.icon} size={20} color={b.color} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.rowTitle}>{tr(b.title)}</Text>
                    <Text style={s.small}>{tr(b.detail)}</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={22} color={colors.textMuted} />
                </Pressable>
              ))}
            </View>

            {d.entryTiers?.length ? (
              <>
                <Heading>{tr('Game entry levels')}</Heading>
                <View style={s.tiers}>
                  {d.entryTiers.map(x => (
                    <View key={x.name} style={[s.tier, x.canAfford === false && { opacity: 0.55 }]}>
                      <Text style={s.tierPts}>{x.points.toLocaleString()}</Text>
                      <Text style={s.rowTitle}>{x.name}</Text>
                      {x.blurb ? <Text style={s.small}>{x.blurb}</Text> : null}
                    </View>
                  ))}
                </View>
              </>
            ) : null}

            <Heading>{tr('Get more points')}</Heading>
            {d.offer ? <Muted>{d.offer.reason}</Muted> : null}
            {d.firstBuyBonus ? <Muted>{tr('Your first pack gives you the points again.')}</Muted> : null}
            {!paid ? <Muted>{tr('Points are not sold in the app. You earn them by playing.')}</Muted> : !d.canBuy ? <Muted>{d.canBuyReason || tr('Points cannot be bought on this account.')}</Muted> : null}
            {paid && d.canBuy ? (
              <View style={s.panel}>
                {d.packs.map(p => (
                  <View key={p.packId} style={s.pack}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.rowTitle}>{`${p.totalPoints.toLocaleString()} ${tr('points')}`}</Text>
                      <Text style={s.small}>{[p.name, p.bonusPoints ? `${tr('includes')} ${p.bonusPoints.toLocaleString()} ${tr('bonus')}` : null].filter(Boolean).join(' · ')}</Text>
                    </View>
                    <View style={{ minWidth: 120 }}><Button label={price(p)} busy={buy.isPending && buy.variables === p.packId} onPress={() => buy.mutate(p.packId)} /></View>
                  </View>
                ))}
              </View>
            ) : null}
            <Heading>{tr('History')}</Heading>
          </View>
        ) : <Heading>{tr('History')}</Heading>}
      </SignedIn>
    </Screen>
  );
}

const BENEFITS: { icon: keyof typeof MaterialIcons.glyphMap; title: string; detail: string; path: string; color: string }[] = [
  { icon: 'redeem', title: 'Spend on perks', detail: 'A VIP trial, discounts and partner offers.', path: '/perks', color: colors.predict },
  { icon: 'ads-click', title: 'Make picks', detail: 'Pick on live matches. Correct picks earn points.', path: '/predict', color: colors.brand },
  { icon: 'sports-esports', title: 'Play games', detail: 'Enter game rooms and shows with your points.', path: '/play', color: colors.fantasy },
  { icon: 'person-add', title: 'Invite friends', detail: 'You both get points when they join.', path: '/invite', color: colors.win },
];

const s = StyleSheet.create({
  hero: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, padding: spacing.l, gap: spacing.s },
  eyebrow: { ...typography.eyebrow, color: colors.textDim, fontSize: sizes.xs },
  balance: { ...typography.mono, color: colors.text, fontSize: sizes.display },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: colors.win },
  panel: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, padding: spacing.m, gap: spacing.m },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  title: { ...typography.title, color: colors.text, fontSize: sizes.l, flex: 1 },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  tiers: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  tier: { flexGrow: 1, flexBasis: 150, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.m, gap: 2 },
  tierPts: { ...typography.mono, color: colors.brand, fontSize: sizes.xl },
  pack: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  day: { ...typography.eyebrow, color: colors.textDim, fontSize: sizes.xs, paddingTop: spacing.m, paddingBottom: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.m, marginBottom: spacing.xs },
  sign: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { ...typography.bodyStrong, color: colors.text, fontSize: sizes.m },
  small: { ...typography.body, color: colors.textMuted, fontSize: sizes.s },
  amount: { ...typography.mono, fontSize: sizes.l },
});
