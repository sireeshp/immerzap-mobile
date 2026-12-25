/** The Bet / Predict hub as designed: matches on the left, your selection on the right (above them on a phone). */
import { useQuery } from '@tanstack/react-query';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { BettingCard } from '@/components/BettingCard';
import { ContentCard } from '@/components/ContentCard';
import { go } from '@/components/ui';
import { cash, compact } from '@/play/cash';
import { POINTS_NOTICE } from '@/play/chips';
import { isPredict, useExperience, usePredictSummary } from '@/play/betMode';
import { useReceipt } from '@/play/quote';
import { usePicksReceipt } from '@/play/pickReceipt';
import { BetSlip } from '@/play/BetSlip';
import { ServerPanels } from '@/predict/Panels';
import { useCan } from '@/predict/api';
import { useSlip } from '@/play/betting';
import { useSession } from '@/state/session';
import { useRoomy } from '@/theme/roomy';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { ContainerModule, ServerPanel } from '@/types/content';

export const hasBetting = (modules: ContainerModule[]) => modules.some(m => m.moduleType === 'BettingGrid');

function Wallet() {
  const exp = useExperience();
  const { signedIn } = useSession();
  const predict = isPredict(exp);
  const points = usePredictSummary(signedIn && predict).data;
  const account = useQuery({ queryKey: ['betting', 'account'], queryFn: () => api<{ balanceMinorUnits: number; currency: string }>('/betting/account'), enabled: signedIn && !predict && !exp.wallet });
  let text = '';
  if (exp.wallet?.kind === 'cash') text = cash(exp.wallet.balanceMinorUnits, exp.wallet.currency);
  else if (predict) text = points ? `${compact(points.totalPoints)} pts` : exp.wallet?.kind === 'points' ? `${compact(exp.wallet.balance)} pts` : '';
  else if (account.data) text = cash(account.data.balanceMinorUnits, account.data.currency);
  if (!signedIn || !text) return null;
  return <View style={styles.pill}><Text style={styles.pillText}>{predict ? text : `${exp.labels.walletTitle} ${text}`}</Text></View>;
}

/** The right-hand side while nothing is chosen yet. */
function EmptyRail() {
  const exp = useExperience();
  const tint = isPredict(exp) ? colors.predict : colors.betting;
  return (
    <View style={[styles.empty, { borderColor: `${tint}55` }]}>
      <Text style={styles.emptyTitle}>{exp.labels.slip}</Text>
      <Text style={styles.emptyText}>{isPredict(exp) ? 'Choose who you think wins and lock your pick.' : 'Tap a result on a match to add it to your slip.'}</Text>
    </View>
  );
}

export function BetHub({ modules, notice, panels }: { modules: ContainerModule[]; notice?: string; panels?: ServerPanel[] }) {
  const exp = useExperience();
  const { width, gutter } = useRoomy();
  const desktop = width >= 1000;
  const legs = useSlip();
  const receipt = useReceipt();
  const locked = usePicksReceipt();
  const chosen = legs.length > 0 || !!receipt || !!locked;
  const create = useCan('createPrediction');
  const list = (
    <View style={{ flex: 1, gap: spacing.xl }}>
      {modules.filter(m => m.moduleType === 'BettingGrid' || m.items?.some(i => i.contentType === 'betting.event')).map(m => (
        <View key={m.moduleId} style={{ gap: spacing.m }}>
          {m.title ? <Text style={styles.section}>{m.title}</Text> : null}
          <View style={styles.grid}>
            {(m.items ?? []).map((item, i) => (
              <View key={`${item.contentId}-${i}`} style={item.contentType === 'betting.event' ? styles.cell : styles.whole}>
                {item.contentType === 'betting.event' ? <BettingCard item={item} /> : <ContentCard item={item} variant="list" />}
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
  return (
    <View style={{ paddingHorizontal: gutter, gap: spacing.l }}>
      <View style={styles.bar}>
        {notice || isPredict(exp) ? <Text style={styles.notice}>{isPredict(exp) ? POINTS_NOTICE : notice}</Text> : <View style={{ flex: 1 }} />}
        {create ? <Pressable accessibilityRole="button" style={[styles.button, styles.create]} onPress={() => go('/predict/create')}><Text style={styles.buttonText}>Create a challenge</Text></Pressable> : null}
        <Pressable accessibilityRole="button" style={styles.button} onPress={() => go('/betting/bets')}><Text style={styles.buttonText}>{exp.labels.history}</Text></Pressable>
        <Wallet />
      </View>
      {desktop ? (
        <View style={styles.cols}>
          {list}
          <View style={[styles.rail, { gap: spacing.m }]}>{chosen ? <BetSlip simulated={!exp.money} /> : <EmptyRail />}<ServerPanels panels={panels} /></View>
        </View>
      ) : (
        <>
          {chosen ? <BetSlip simulated={!exp.money} /> : null}
          {list}
          <ServerPanels panels={panels} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, flexWrap: 'wrap' },
  notice: { flex: 1, color: colors.textMuted, fontSize: sizes.s },
  button: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, paddingHorizontal: spacing.l, paddingVertical: spacing.s + 2, backgroundColor: colors.surface },
  buttonText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  create: { borderColor: colors.brand, backgroundColor: `${colors.brand}1A` },
  pill: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, paddingHorizontal: spacing.l, paddingVertical: spacing.s + 2, backgroundColor: colors.surface },
  pillText: { color: colors.text, fontSize: sizes.s, ...typography.mono },
  section: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  cols: { flexDirection: 'row', gap: spacing.xl, alignItems: 'flex-start' },
  rail: { width: 360 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.lg, padding: spacing.l, gap: spacing.s },
  emptyTitle: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  emptyText: { color: colors.textMuted, fontSize: sizes.s },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.m },
  cell: { flexGrow: 1, flexBasis: 320 },
  whole: { width: '100%' },
});
