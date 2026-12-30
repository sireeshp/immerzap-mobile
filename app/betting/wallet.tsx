/** The balance, in points or in money as the server says, and what moved it. */
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Empty, Loading, Problem, Screen, Windowed } from '@/components/ui';
import { useExperience } from '@/play/betMode';
import { cash } from '@/play/cash';
import { useWalletQuery, type Transaction } from '@/predict/api';
import { Box, SignedIn } from '@/predict/parts';
import { useRoomy } from '@/theme/roomy';
import { colors, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

/** The server says `credit` or `debit` for points, `in` or `out` for money. */
const isIn = (t: Transaction) => t.direction === 'credit' || t.direction === 'in';

export default function WalletScreen() {
  const { gutter } = useRoomy();
  const exp = useExperience();
  const q = useWalletQuery();
  const w = q.data;
  const amount = (t: Transaction) => (t.amountMinor != null ? cash(t.amountMinor, w?.balance.currency ?? 'USD') : `${t.value ?? 0} ${w?.balance.unit ?? 'pts'}`);
  return (
    <Screen title={exp.labels.walletTitle} fill wide={720 + gutter * 2}>
      <ScrollView contentContainerStyle={{ padding: gutter, gap: 12, paddingBottom: 80, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <SignedIn what="your balance">
          {q.isLoading ? <Loading /> : null}
          <Problem error={q.error} />
          {w ? (
            <Box hot>
              <Text style={styles.small}>{tr('BALANCE')}</Text>
              <Text style={styles.big}>{w.balance.formatted ?? (w.balance.amountMinor != null ? cash(w.balance.amountMinor, w.balance.currency ?? 'USD') : `${(w.balance.available ?? 0).toLocaleString()} ${w.balance.unit ?? 'pts'}`)}</Text>
              {w.balance.pending ? <Text style={styles.small}>{w.balance.pending.toLocaleString()} {tr('pending')}</Text> : null}
            </Box>
          ) : null}
          {w && !w.transactions.length ? <Empty>{tr('Nothing has moved yet.')}</Empty> : null}
          {w ? <Windowed items={w.transactions} noun="transactions" render={t => (
            <View key={t.transactionId} style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.text}>{t.description ?? t.type}</Text>
                <Text style={styles.small}>{new Date(t.createdAt).toLocaleString()}{t.status && t.status !== 'completed' ? ` · ${t.status}` : ''}</Text>
              </View>
              <Text style={[styles.amount, { color: isIn(t) ? colors.betting : colors.text }]}>{isIn(t) ? '+' : '−'}{amount(t)}</Text>
            </View>
          )} /> : null}
        </SignedIn>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  big: { color: colors.text, fontSize: 36, ...typography.mono },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  text: { color: colors.text, fontSize: sizes.m, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, padding: spacing.m, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  amount: { fontSize: sizes.m, ...typography.mono },
});
