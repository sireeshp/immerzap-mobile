/** A creator's code, the fans it brought, what they earned and how to be paid. The share (30 to 50 percent) and the rules are the server's. */
import * as Clipboard from 'expo-clipboard';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '@/api/http';
import { Button, Field, go, Heading, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Code { code: string; sharePercent: number; active: boolean; fans: number; link: string; sales: { fans: number; sales: number; grossMinor: number; earnedMinor: number } }
interface Balance { pendingMinor: number; availableMinor: number; requestedMinor: number; paidMinor: number; currency: string; minPayoutMinor: number; sharePercent: number }
interface Item { id: string; source?: string; purpose?: string; creator_minor: number; gross_minor?: number; share_percent?: number; status: string; currency?: string }
interface Payout { id: string; amount_minor: number; currency: string; status: string; method: string; created_at: string }
interface Statement { balance: Balance; items: Item[]; payouts: Payout[] }

const money = (minor: number, cur = 'USD') => `${(minor / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
const STATUS: Record<string, string> = { pending: 'Waiting to be released', available: 'Ready to withdraw', requested: 'Payout requested', paid: 'Paid', reversed: 'Refunded, taken back' };

function Body() {
  const client = useQueryClient();
  const code = useQuery({ queryKey: ['creator', 'code'], queryFn: () => api<Code>('/creators/code'), retry: false });
  const money$ = useQuery({ queryKey: ['creator', 'earnings'], queryFn: () => api<Statement>('/creators/earnings'), retry: false });
  const [destination, setDestination] = useState('');
  const [copied, setCopied] = useState(false);
  const pay = useMutation({
    mutationFn: () => api('/creators/payouts', { body: { method: 'bank', destination: destination.trim() } }),
    onSuccess: () => { setDestination(''); client.invalidateQueries({ queryKey: ['creator'] }); },
  });
  if (code.isLoading || money$.isLoading) return <Loading />;
  const none = code.error instanceof ApiError && code.error.status === 404;
  const c = code.data;
  const st = money$.data;
  const b = st?.balance;
  return (
    <>
      {none ? (
        <View style={styles.card}>
          <Heading>{tr('Become a creator')}</Heading>
          <Muted>{tr('Creators get their own code and link. When fans who join through it buy a VIP Pass or cosmetics, you earn a share of the sale. Apply, and once approved your code appears here.')}</Muted>
          <Button label={tr('APPLY')} onPress={() => go('/talent/creator')} />
        </View>
      ) : c ? (
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>{tr('YOUR CREATOR CODE')}</Text>
          <Text style={styles.code}>{c.code}</Text>
          <Text style={styles.sub}>{tr('You earn')} {c.sharePercent}{tr('% of what fans you bring spend')}{c.active ? '' : ' (paused)'}</Text>
          <View style={styles.stats}>
            <Stat label={tr('Fans')} value={c.fans} /><Stat label={tr('Sales')} value={c.sales?.sales ?? 0} /><Stat label={tr('Earned')} value={money(c.sales?.earnedMinor ?? 0, b?.currency)} />
          </View>
          <Text style={styles.link} selectable>{c.link}</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}><Button secondary label={copied ? 'COPIED' : 'COPY LINK'} onPress={() => { Clipboard.setStringAsync(c.link).then(() => setCopied(true)).catch(() => undefined); }} /></View>
            <View style={{ flex: 1 }}><Button label={tr('SHARE')} onPress={() => { Share.share({ message: `Watch the match with me on Immerzap: ${c.link}`, url: c.link }).catch(() => undefined); }} /></View>
          </View>
          <Muted>{tr('Pin this link in your stream or room while you watch. People who join through it are yours for good.')}</Muted>
        </View>
      ) : <Problem error={code.error} />}

      {b ? (
        <View style={styles.card}>
          <Heading>{tr('Your balance')}</Heading>
          <View style={styles.stats}>
            <Stat label={tr('Ready')} value={money(b.availableMinor, b.currency)} /><Stat label={tr('Waiting')} value={money(b.pendingMinor, b.currency)} />
            <Stat label={tr('Requested')} value={money(b.requestedMinor, b.currency)} /><Stat label={tr('Paid')} value={money(b.paidMinor, b.currency)} />
          </View>
          <Muted>{tr('Sales wait until they are released, and a refund takes the share back. The smallest payout is')} {money(b.minPayoutMinor, b.currency)}.</Muted>
          {b.availableMinor >= b.minPayoutMinor ? (
            <>
              <Field label={tr('Where to send it (bank or UPI details)')} value={destination} onChangeText={setDestination} autoCapitalize="none" maxLength={200} />
              <Problem error={pay.error} />
              <Button label={`WITHDRAW ${money(b.availableMinor, b.currency).toUpperCase()}`} busy={pay.isPending} disabled={destination.trim().length < 3} onPress={() => pay.mutate()} />
              <Muted>{tr('To be paid you must have verified your identity.')}</Muted>
            </>
          ) : null}
        </View>
      ) : null}

      {st?.payouts?.length ? (
        <View style={styles.card}>
          <Heading>{tr('Payouts')}</Heading>
          {st.payouts.map(p => <View key={p.id} style={styles.line}><Text style={styles.t}>{money(p.amount_minor, p.currency)}</Text><Text style={styles.m}>{STATUS[p.status] ?? p.status} · {new Date(p.created_at).toLocaleDateString()}</Text></View>)}
        </View>
      ) : null}

      {st?.items?.length ? (
        <View style={styles.card}>
          <Heading>{tr('Earnings')}</Heading>
          {st.items.slice(0, 30).map(i => (
            <View key={i.id} style={styles.line}>
              <View style={{ flex: 1 }}><Text style={styles.t}>{i.source === 'sale' ? `Sale${i.purpose ? `: ${i.purpose.replace(/_/g, ' ')}` : ''}` : 'Ad share'}</Text><Text style={styles.m}>{STATUS[i.status] ?? i.status}{i.share_percent ? ` · ${i.share_percent}% of ${money(i.gross_minor ?? 0, i.currency)}` : ''}</Text></View>
              <Text style={[styles.amt, i.status === 'reversed' && { color: colors.textDim, textDecorationLine: 'line-through' }]}>{money(i.creator_minor, i.currency)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
}

const Stat = ({ label, value }: { label: string; value: string | number }) => <View style={styles.stat}><Text style={styles.statV}>{value}</Text><Text style={styles.statL}>{label}</Text></View>;

export default function CreatorEarnings() {
  return <Screen title={tr('Creator earnings')} wide={720}><SignedIn why={tr('Sign in to see your creator code and earnings.')}><Body /></SignedIn></Screen>;
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.brand, padding: spacing.xl, gap: spacing.m, alignItems: 'center' },
  eyebrow: { ...typography.eyebrow, color: colors.textMuted, fontSize: sizes.xs },
  code: { color: colors.text, fontSize: 40, ...typography.mono, letterSpacing: 2 },
  sub: { color: colors.textMuted, fontSize: sizes.m, fontWeight: '700', textAlign: 'center' },
  link: { color: colors.brandHi, fontSize: sizes.s, fontWeight: '700' },
  row: { flexDirection: 'row', gap: spacing.s, alignSelf: 'stretch' },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.m },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s, alignSelf: 'stretch' },
  stat: { flexGrow: 1, flexBasis: 90, backgroundColor: colors.ink, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.s, alignItems: 'center', gap: 2 },
  statV: { color: colors.text, fontSize: sizes.m, ...typography.mono },
  statL: { color: colors.textDim, fontSize: sizes.xs, fontWeight: '700' },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.m, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  t: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  m: { color: colors.textMuted, fontSize: sizes.xs },
  amt: { color: '#2BD576', fontSize: sizes.m, ...typography.mono },
});
