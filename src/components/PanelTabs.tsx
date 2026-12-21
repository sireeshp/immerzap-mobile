/** The things that go with a video, one tab each, and the line or two that stays above it. */
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { usePanelData } from '@/api/client';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { ContextPanel } from '@/types/content';

export interface Tab { id: string; label: string; content: () => ReactNode }

/** Only the open tab is drawn. The one picked stays picked while the list changes around it. */
export function PanelTabs({ tabs, accent = colors.brand }: { tabs: Tab[]; accent?: string }) {
  const [picked, setPicked] = useState<string>();
  const open = tabs.find(t => t.id === picked) ?? tabs[0];
  if (!open) return null;
  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bar} contentContainerStyle={styles.barRow} accessibilityRole="tablist">
        {tabs.map(t => {
          const on = t.id === open.id;
          return (
            <Pressable key={t.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setPicked(t.id)}
              style={[styles.tab, on && { borderBottomColor: accent }]}>
              <Text style={[styles.label, on && styles.labelOn]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.body}>{open.content()}</View>
    </View>
  );
}

interface Score { home?: string; away?: string; homeScore?: number | string; awayScore?: number | string; period?: string; clock?: string }

/** A stats panel holds its score either itself or in its first item. */
export function scoreOf(payload: unknown): Score | undefined {
  const p = payload as { scoreline?: Score; items?: { info?: { stats?: { scoreline?: Score } } }[] } | undefined;
  const score = p?.scoreline ?? p?.items?.[0]?.info?.stats?.scoreline;
  return score?.home && score.away ? score : undefined;
}

/** The score when there is one, under the title of what is playing. */
export function MatchStrip({ title, stats }: { title: string; stats?: ContextPanel }) {
  const { data } = usePanelData(stats?.dataUrl, stats?.refreshSec);
  const score = scoreOf(data ?? stats?.payload);
  return (
    <View style={styles.strip}>
      {score ? (
        <View style={styles.scoreRow}>
          <Text style={[styles.team, styles.right]} numberOfLines={1}>{score.home}</Text>
          <Text style={styles.score}>{`${score.homeScore ?? '–'} – ${score.awayScore ?? '–'}`}</Text>
          <Text style={styles.team} numberOfLines={1}>{score.away}</Text>
        </View>
      ) : null}
      <Text style={styles.title} numberOfLines={1}>
        {[title, score?.period, score?.clock].filter(Boolean).join(' · ')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexGrow: 0, borderBottomWidth: 1, borderBottomColor: colors.border },
  barRow: { paddingHorizontal: spacing.l, gap: spacing.l },
  tab: { paddingVertical: spacing.m, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  label: { color: colors.textMuted, fontSize: sizes.s, fontWeight: '600' },
  labelOn: { color: colors.text },
  body: { paddingTop: spacing.l },
  strip: { marginHorizontal: spacing.l, marginBottom: spacing.s, padding: spacing.s, gap: 2, backgroundColor: colors.ink, borderRadius: radius.md },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  team: { flex: 1, color: colors.text, fontSize: sizes.s, ...typography.bodyStrong },
  right: { textAlign: 'right' },
  score: { color: colors.text, fontSize: sizes.l, ...typography.mono },
  title: { color: colors.textMuted, fontSize: sizes.xs, textAlign: 'center' },
});
