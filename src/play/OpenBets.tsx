/** Money bets still open on this match, read from the server so they are still there after a refresh. */
import { useQuery } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { money, Windowed } from '@/components/ui';
import { isPredict, useExperience } from '@/play/betMode';
import type { Bet } from '@/play/betting';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { MatchExperience } from '@/match/api';
import { tr } from '@/i18n/tr';

export function OpenBets({ data }: { data: MatchExperience }) {
  const exp = useExperience();
  const { signedIn } = useSession();
  const q = useQuery({ queryKey: ['betting', 'bets'], queryFn: () => api<{ items: Bet[] }>('/betting/bets'), enabled: signedIn && !isPredict(exp) && !exp.legacy && exp.mode !== 'off', retry: false });
  const ids = new Set(data.markets.flatMap(m => m.selections.map(s => s.selectionId)));
  const mine = (q.data?.items ?? []).filter(b => b.status === 'open' && b.selections.some(s => ids.has(s.selectionId) || s.selectionId.startsWith(`${data.matchId}|`)));
  if (!mine.length) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.h}>{tr('Your open bets on this match')}</Text>
      <Windowed items={mine} step={15} noun="bets" render={b => (
        <View key={b.betId} style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{b.selections.map(s => s.label).join(' + ')}</Text>
            <Text style={styles.muted}>{b.selections[0]?.market} · {money(b.stakeMinorUnits, b.currency)} @ {b.odds}</Text>
          </View>
          <Text style={styles.ret}>{money(b.potentialReturnMinorUnits, b.currency)}</Text>
        </View>
      )} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  h: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  name: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: sizes.xs },
  ret: { color: colors.text, fontSize: sizes.m, ...typography.mono },
});
