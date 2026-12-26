/** Market picks: home, draw or away on football, basketball and esports matches our own engine does not cover. Points only. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Empty, Heading, Loading, Muted, Problem, Screen, SignedIn, Windowed } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Offer { eventId: string; sport?: string; league?: string; home: string; away: string; startsAt?: string; stakePoints?: number; priced?: boolean; note?: string; choices: { side: string; label: string; rewardPoints: number }[]; yourPick?: { side: string; status: string } | null }
interface Mine { pickId: string; eventId: string; sport?: string; home: string; away: string; startsAt?: string; side: string; label?: string; rewardPoints?: number; stakePoints?: number; status?: string; result?: string; outcome?: string }
const when = (s?: string) => (s ? new Date(s).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' }) : '');

function Body() {
  const client = useQueryClient();
  const offers = useQuery({ queryKey: ['market-picks'], queryFn: () => api<{ items?: Offer[] } | Offer[]>('/market-picks') });
  const mine = useQuery({ queryKey: ['market-picks', 'mine'], queryFn: () => api<{ items?: Mine[] } | Mine[]>('/market-picks/mine') });
  const pick = useMutation({
    mutationFn: (v: { eventId: string; side: string }) => api('/market-picks', { body: v }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['market-picks'] }); client.invalidateQueries({ queryKey: ['predictions'] }); },
  });
  const list = <T,>(d: unknown): T[] => (Array.isArray(d) ? d : ((d as { items?: T[] } | undefined)?.items ?? [])) as T[];
  const o = list<Offer>(offers.data);
  const m = list<Mine>(mine.data);
  return (
    <Screen title={tr('Market picks')} wide={720} list={{
      data: o,
      key: x => x.eventId,
      render: (x: Offer) => (
        <View style={styles.card}>
          <Text style={styles.small}>{[x.league ?? x.sport, when(x.startsAt)].filter(Boolean).join(' · ')}</Text>
          <Text style={styles.t}>{x.home} v {x.away}</Text>
          <View style={styles.chips}>
            {x.choices.map(c => {
              const mineSide = x.yourPick?.side === c.side;
              return (
                <Pressable key={c.side} accessibilityRole="button" accessibilityState={{ selected: mineSide }} disabled={!!x.yourPick || pick.isPending} style={[styles.chip, mineSide && styles.on]} onPress={() => pick.mutate({ eventId: x.eventId, side: c.side })}>
                  <Text style={styles.t}>{c.label}</Text><Text style={styles.small}>+{c.rewardPoints}</Text>
                </Pressable>
              );
            })}
          </View>
          {x.stakePoints ? <Text style={styles.small}>{tr('Stake')} {x.stakePoints} {tr('pts')}{x.yourPick ? ` · picked ${x.yourPick.side}, ${x.yourPick.status}` : ''}</Text> : null}
          {x.note ? <Muted>{x.note}</Muted> : null}
        </View>
      ),
      empty: offers.data ? <Empty>{tr('No matches to pick right now.')}</Empty> : null,
      footer: (
        <View style={{ gap: spacing.m }}>
          {m.length ? <Heading>{tr('My market picks')}</Heading> : null}
          <Windowed items={m} noun="picks" gap={spacing.m} render={x => (
            <View key={x.pickId} style={styles.card}>
              <Text style={styles.t}>{x.home} v {x.away}</Text>
              <Text style={styles.small}>{[x.label ?? x.side, x.result ?? x.status, x.outcome].filter(Boolean).join(' · ')}</Text>
            </View>
          )} />
        </View>
      ),
    }}>
      <Muted>{tr('Pick a side before kick-off. Points only: they are free and have no cash value.')}</Muted>
      {offers.isLoading ? <Loading /> : null}
      <Problem error={offers.error ?? pick.error} />
    </Screen>
  );
}

export default function MarketPicks() {
  const { signedIn, ready } = useSession();
  if (ready && signedIn) return <Body />;
  return <Screen title={tr('Market picks')} wide={720}><SignedIn why={tr('Sign in to make market picks.')}><></></SignedIn></Screen>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  t: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  chip: { flexGrow: 1, minHeight: 52, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', padding: spacing.s },
  on: { borderColor: colors.predict, backgroundColor: `${colors.predict}33` },
});
