/** The pick or bet beside the match: the main market as big tiles, other markets under it, then your slip. */
import { MaterialIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { toggleLeg, useSlip } from '@/play/betting';
import { go } from '@/components/ui';
import { isPredict, useExperience } from '@/play/betMode';
import { useCan } from '@/predict/api';
import { BetSlip } from '@/play/BetSlip';
import { useReceipt } from '@/play/quote';
import { usePicksReceipt } from '@/play/pickReceipt';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { LockOption, Market, MatchExperience } from './api';

function MarketBlock({ market, data, main }: { market: Market; data: MatchExperience; main?: boolean }) {
  const exp = useExperience();
  const slip = useSlip();
  const predict = isPredict(exp);
  const tint = predict ? colors.predict : colors.betting;
  const title = data.match.title;
  const chosen = market.selections.find(s => slip.some(l => l.selectionId === s.selectionId));
  const lockAt = slip.find(l => l.selectionId === chosen?.selectionId)?.lockAt;
  const open = data.match.status !== 'finished' && !market.suspended;
  const pick = (sel: Market['selections'][number], at?: string) =>
    toggleLeg({ selectionId: sel.selectionId, label: sel.label, odds: sel.odds, matchId: data.matchId, match: title, market: market.name, lockAt: at });
  const pickLock = (o: LockOption) => chosen && pick({ ...chosen }, o.at) ;
  return (
    <View style={[styles.card, main && { borderColor: tint }]}>
      <View style={styles.head}>
        <Text style={styles.small}>{main ? (data.match.status === 'finished' ? 'Closed' : 'Closes when the match ends') : market.name}</Text>
        {predict ? <Text style={[styles.pts, { color: tint }]}>+{exp.rewardPoints} pts</Text> : null}
      </View>
      <Text style={styles.title}>{market.event ?? market.name}</Text>
      {main && market.selections.length === 2 && market.selections.every(x => x.probability != null) ? (
        <View style={{ gap: 4 }}>
          <View style={styles.split}>
            <View style={{ flex: market.selections[0].probability!, backgroundColor: colors.brand }} />
            <View style={{ flex: market.selections[1].probability!, backgroundColor: colors.live }} />
          </View>
          <View style={styles.head}>
            {market.selections.map(x => <Text key={x.selectionId} style={styles.small}>{x.label} {Math.round(x.probability! * 100)}%</Text>)}
          </View>
        </View>
      ) : null}
      <View style={styles.tiles}>
        {market.selections.map(sel => {
          const on = chosen?.selectionId === sel.selectionId;
          return (
            <Pressable
              key={sel.selectionId} disabled={!open} accessibilityRole="button" accessibilityState={{ selected: on, disabled: !open }}
              accessibilityLabel={`${sel.label}${exp.showOdds ? `, odds ${sel.odds}` : ''}`}
              style={[styles.tile, on && { borderColor: tint, backgroundColor: `${tint}22`, borderWidth: 2 }, !open && { opacity: 0.5 }]}
              onPress={() => pick(sel, market.lockOptions.find(o => o.available)?.at)}
            >
              <Text style={styles.tileLabel}>{sel.label}</Text>
              {exp.showOdds ? <Text style={styles.odds}>{sel.odds.toFixed(2)}</Text> : null}
              {on ? <View style={[styles.check, { backgroundColor: tint }]}><MaterialIcons name="check" size={14} color={predict ? colors.text : colors.textInverse} /></View> : null}
            </Pressable>
          );
        })}
      </View>
      {predict && chosen && market.lockOptions.length ? (
        <>
          <Text style={styles.small}>Lock time</Text>
          <View style={styles.tiles}>
            {market.lockOptions.map(o => (
              <Pressable key={o.at} disabled={!o.available} style={[styles.lock, lockAt === o.at && { borderColor: tint, backgroundColor: `${tint}22` }, !o.available && { opacity: 0.4 }]} onPress={() => pickLock(o)} accessibilityRole="button">
                <Text style={styles.lockText}>{o.text}</Text>
                {!o.available ? <Text style={styles.small}>Passed</Text> : null}
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

export function PickRail({ data }: { data: MatchExperience }) {
  const [main, ...rest] = data.markets;
  const slipLegs = useSlip();
  const slipReceipt = useReceipt();
  const slipPicks = usePicksReceipt();
  const slip = slipLegs.length > 0 || !!slipReceipt || !!slipPicks;
  const create = useCan('createPrediction');
  if (!main) return null;
  return (
    <View style={{ gap: spacing.m }}>
      <MarketBlock market={main} data={data} main />
      {slip ? <BetSlip simulated={!data.experience.money} /> : null}
      {create && !slipPicks ? (
        <Pressable accessibilityRole="button" style={styles.create} onPress={() => go(`/predict/create?matchId=${encodeURIComponent(data.matchId)}`)}>
          <Text style={styles.createText}>Create prediction</Text>
        </Pressable>
      ) : null}
      {rest.map(m => <MarketBlock key={m.marketKey} market={m} data={data} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.m },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  pts: { fontSize: sizes.xs, ...typography.mono, backgroundColor: `${colors.predict}22`, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
  title: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  split: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  tile: { flexGrow: 1, flexBasis: 120, minHeight: 64, justifyContent: 'center', gap: 4, padding: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink },
  tileLabel: { color: colors.text, fontSize: sizes.m, fontWeight: '700', paddingRight: 22 },
  odds: { color: colors.text, fontSize: sizes.xl, ...typography.mono },
  check: { position: 'absolute', top: 8, right: 8, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  lock: { flexGrow: 1, flexBasis: 140, padding: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink, gap: 2 },
  create: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  createText: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  lockText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
});
