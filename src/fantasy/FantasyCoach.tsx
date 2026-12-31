/** The free AI Coach for a saved fantasy team: what each player is expected to score from recorded history, who could break, and swaps worth a look.
 *  Never a forecast: the server's own "grounding" line is always shown. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Heading, Loading, Muted, Problem } from '@/components/ui';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface CoachPlayer {
  playerId: string; name: string; role?: string; credits?: number; captain?: boolean; viceCaptain?: boolean; expectedPoints?: number;
  ownershipPercent?: number | null; form?: string | null; confidence?: 'low' | 'medium' | 'high'; why?: string; couldBreak?: string[];
}
interface Coach {
  label?: string; grounding?: string; expectedPoints?: number; aiTeamExpectedPoints?: number | null; credits?: number; captainNote?: string;
  players?: CoachPlayer[]; swaps?: { out: string; in: string; role?: string; expectedGain?: number }[]; balance?: { high?: number; medium?: number; low?: number }; locked?: boolean;
}

export function FantasyCoach({ matchId, teamId }: { matchId: string; teamId: string }) {
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState('');
  const q = useQuery({ queryKey: ['fantasy', 'coach', matchId, teamId], enabled: on, retry: false, queryFn: () => api<Coach>(`/fantasy/matches/${encodeURIComponent(matchId)}/teams/${encodeURIComponent(teamId)}/coach`) });
  const d = q.data;
  if (!on) return <Button secondary label={tr('ASK THE AI COACH (FREE)')} onPress={() => setOn(true)} />;
  return (
    <View style={styles.card}>
      <Heading>{d?.label ?? tr('AI Coach')}</Heading>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {d ? (
        <>
          {d.grounding ? <Muted>{d.grounding}</Muted> : null}
          <Text style={styles.name}>{[d.expectedPoints != null ? `${tr('Expected')} ${d.expectedPoints}` : null, d.aiTeamExpectedPoints != null ? `${tr('Coach team')} ${d.aiTeamExpectedPoints}` : null, d.credits != null ? `${d.credits} ${tr('credits')}` : null].filter(Boolean).join(' · ')}</Text>
          {d.captainNote ? <Muted>{d.captainNote}</Muted> : null}
          {d.balance ? <Text style={styles.small}>{`${tr('Safe')} ${d.balance.high ?? 0} · ${tr('Medium')} ${d.balance.medium ?? 0} · ${tr('Risky')} ${d.balance.low ?? 0}`}</Text> : null}
          {(d.players ?? []).map(p => (
            <Pressable key={p.playerId} accessibilityRole="button" style={styles.row} onPress={() => setOpen(o => (o === p.playerId ? '' : p.playerId))}>
              <View style={styles.between}>
                <Text style={styles.name}>{`${p.name}${p.captain ? ' (C)' : p.viceCaptain ? ' (VC)' : ''}`}</Text>
                <Text style={styles.small}>{[p.expectedPoints != null ? `${p.expectedPoints} ${tr('pts')}` : null, p.confidence ? tr(p.confidence) : null].filter(Boolean).join(' · ')}</Text>
              </View>
              {p.form ? <Text style={styles.small}>{p.form}</Text> : null}
              {open === p.playerId ? (
                <>
                  {p.why ? <Text style={styles.small}>{p.why}</Text> : null}
                  {(p.couldBreak ?? []).map((t, i) => <Text key={i} style={styles.small}>{`• ${t}`}</Text>)}
                </>
              ) : null}
            </Pressable>
          ))}
          {d.swaps?.length ? <><Heading>{tr('Swaps to look at')}</Heading>{d.swaps.map((s, i) => <Text key={i} style={styles.small}>{`${s.out} → ${s.in}${s.role ? ` (${s.role})` : ''}${s.expectedGain != null ? ` · +${s.expectedGain}` : ''}`}</Text>)}</> : null}
          <Muted>{tr('This is a read of past records, not a forecast. Play Points have no cash value.')}</Muted>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: spacing.s },
  row: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingVertical: spacing.s, gap: 2 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.s },
  name: { flex: 1, color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
});
