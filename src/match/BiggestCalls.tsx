/** "Biggest calls": the five open questions worth the most here (Play Points, shields, badges, items), best first. Signed-in people only: the server answers only them. */
import { useQuery } from '@tanstack/react-query';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Heading } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import { showInSheet } from './sheetOpener';

interface Value { points?: number; shields?: number; badges?: number; items?: number; score?: number; tier?: string }
interface Featured { predictionId: string; question: string; value?: Value; flash?: boolean }

export function BiggestCalls({ matchId, on = true }: { matchId: string; on?: boolean }) {
  const { signedIn } = useSession();
  const q = useQuery({ queryKey: ['predictions', 'options', matchId, signedIn], enabled: on && signedIn && !!matchId, retry: false, refetchInterval: 60_000, queryFn: () => api<{ featured?: Featured[] }>(`/predictions/matches/${encodeURIComponent(matchId)}/options`) });
  const items = q.data?.featured ?? [];
  if (!items.length) return null;
  return (
    <View style={{ gap: spacing.xs }}>
      <Heading>{tr('Biggest calls')}</Heading>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.s }}>
        {items.map(f => (
          <Pressable key={f.predictionId} accessibilityRole="button" style={styles.card}
            onPress={() => { showInSheet(`/market/${encodeURIComponent(matchId)}/${encodeURIComponent(f.predictionId)}?q=${encodeURIComponent(f.question)}`); }}>
            <Text style={styles.q} numberOfLines={3}>{f.question}</Text>
            <Text style={styles.small}>{[f.value?.points ? `${f.value.points} ${tr('pts')}` : null, f.value?.shields ? `🛡 ${f.value.shields}` : null, f.value?.badges ? `🏅 ${f.value.badges}` : null, f.flash ? tr('Quick') : null].filter(Boolean).join(' · ')}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: 220, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.predict, padding: spacing.m, gap: 4 },
  q: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  small: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '700' },
});
