/**
 * Match panels whose payload is a plain object (stats, timeline, line-ups,
 * predictions and polls), in the same shape the headset app reads.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Windowed } from '@/components/ui';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';

export const FLAT_PANELS = ['stats', 'timeline', 'lineup', 'predict', 'poll'];

export function FlatPanel({ type, data, accent }: { type: string; data: any; accent: string }) {
  const [picked, setPicked] = useState<string>();

  if (type === 'stats' && data.scoreline) {
    const s = data.scoreline;
    return (
      <View style={styles.block}>
        <View style={styles.row}>
          <Text style={styles.team}>{s.home}</Text>
          <Text style={[styles.score, { color: accent }]}>{s.homeScore} – {s.awayScore}</Text>
          <Text style={[styles.team, styles.right]}>{s.away}</Text>
        </View>
        <Text style={styles.centre}>{[s.period, s.clock].filter(Boolean).join(' · ')}</Text>
        {(data.teamStats ?? []).map((r: any) => (
          <View key={r.label} style={styles.row}>
            <Text style={styles.value}>{r.home}</Text>
            <Text style={styles.label}>{r.label}</Text>
            <Text style={[styles.value, styles.right]}>{r.away}</Text>
          </View>
        ))}
      </View>
    );
  }

  if (type === 'timeline') {
    return (
      <View style={styles.block}>
        <Windowed items={(data.events ?? []) as any[]} step={25} gap={0} noun="events" render={(e: any) => (
          <Text key={`${e.minute}-${e.detail}`} style={styles.line}>
            <Text style={{ color: accent }}>{e.minute}′  </Text>
            {e.detail}
            {e.team ? ` · ${e.team}` : ''}
          </Text>
        )} />
      </View>
    );
  }

  if (type === 'lineup') {
    return (
      <View style={styles.row}>
        {[data.home, data.away].filter(Boolean).map((team: any) => (
          <View key={team.teamName} style={{ flex: 1, gap: 4 }}>
            <Text style={[styles.team, { color: accent }]}>{team.teamName}</Text>
            <Windowed items={(team.players ?? []) as any[]} step={25} gap={4} noun="players" render={(p: any) => (
              <Text key={`${p.number}-${p.name}`} style={styles.line}>{p.number}  {p.name}</Text>
            )} />
          </View>
        ))}
      </View>
    );
  }

  // Predictions and polls are a question with choices; polls show the split once you vote.
  const poll = type === 'poll' ? data.activePoll : undefined;
  const question = poll ?? data.currentQuestion;
  if (!question) return null;
  return (
    <View style={styles.block}>
      <Text style={styles.team}>{poll ? poll.question : question.text}</Text>
      {(question.options ?? []).map((o: any) => (
        <Pressable
          key={o.optionId}
          style={[styles.option, picked === o.optionId && { borderColor: accent }]}
          onPress={() => setPicked(o.optionId)}
        >
          <Text style={styles.line}>{o.label}</Text>
          <Text style={{ color: accent }}>
            {poll ? (picked ? `${o.percentage}%` : '') : `${o.odds}×`}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.s },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.s },
  team: { flex: 1, color: colors.text, fontSize: sizes.s, ...typography.title },
  score: { fontSize: sizes.l, ...typography.title },
  right: { textAlign: 'right' },
  centre: { textAlign: 'center', color: colors.textMuted, fontSize: sizes.xs },
  value: { flex: 1, color: colors.text, fontSize: sizes.s },
  label: { color: colors.textMuted, fontSize: sizes.xs },
  line: { color: colors.text, fontSize: sizes.s },
  option: {
    flexDirection: 'row', justifyContent: 'space-between', borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.m,
  },
});
