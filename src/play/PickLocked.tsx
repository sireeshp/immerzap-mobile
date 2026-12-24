/** After a pick is sent: what was locked, what it pays, and where to go next. Works for any sport; the words come from the server's labels. */
import { MaterialIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { go } from '@/components/ui';
import { useCan } from '@/predict/api';
import { useExperience } from './betMode';
import { showPicks, usePicksReceipt } from './pickReceipt';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';

const at = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '');

export function PickLocked() {
  const exp = useExperience();
  const picks = usePicksReceipt();
  const create = useCan('createPrediction');
  const tint = colors.predict;
  if (!picks) return null;
  const open = (p: (typeof picks)[number]) => !p.lockAt || Date.parse(p.lockAt) > Date.now();
  return (
    <View style={[styles.panel, { borderColor: tint }]}>
      {picks.map(p => (
        <View key={p.pickId} style={{ gap: spacing.s }}>
          <View style={styles.head}>
            <View style={styles.icon}><MaterialIcons name="lock" size={22} color={tint} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{exp.labels.receiptTitle}: {p.label}</Text>
              <Text style={styles.sub}>{p.market}</Text>
            </View>
          </View>
          <View style={styles.row}>
            <Text style={styles.pending}>{exp.labels.pending.toUpperCase()}</Text>
            <Text style={[styles.pts, { color: tint }]}>+{p.rewardPoints} pts</Text>
          </View>
          <View style={styles.row}><Text style={styles.label}>{exp.labels.return}</Text><Text style={styles.value}>+{p.rewardPoints} pts</Text></View>
          {p.lockAt ? <View style={styles.row}><Text style={styles.label}>{open(p) ? 'Locks at' : 'Locked at'}</Text><Text style={styles.value}>{at(p.lockAt)}</Text></View> : null}
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !open(p) }} disabled={!open(p)} style={[styles.ghost, !open(p) && { opacity: 0.4 }]} onPress={() => showPicks(null)}>
            <Text style={styles.ghostText}>Change</Text>
          </Pressable>
        </View>
      ))}
      <Pressable accessibilityRole="button" style={[styles.primary, { backgroundColor: tint }]} onPress={() => go('/betting/bets')}><Text style={styles.primaryText}>View {exp.labels.history}</Text></Pressable>
      <Pressable accessibilityRole="button" style={styles.ghost} onPress={() => showPicks(null)}><Text style={styles.ghostText}>Make another pick</Text></Pressable>
      {create ? <Pressable accessibilityRole="button" style={styles.ghost} onPress={() => go(`/predict/create?matchId=${encodeURIComponent(picks[0]!.matchId)}`)}><Text style={styles.ghostText}>Create prediction</Text></Pressable> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, padding: spacing.l, gap: spacing.m },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  icon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: `${colors.predict}22`, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  sub: { color: colors.textMuted, fontSize: sizes.s },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pending: { color: colors.warning, backgroundColor: `${colors.warning}22`, fontSize: sizes.xs, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm, overflow: 'hidden' },
  pts: { fontSize: sizes.xs, ...typography.mono },
  label: { color: colors.textMuted, fontSize: sizes.s },
  value: { color: colors.text, fontSize: sizes.s, ...typography.mono },
  primary: { minHeight: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  ghost: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center' },
  ghostText: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
});
