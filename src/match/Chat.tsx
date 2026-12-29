/** What the analyst makes of the match, as cards. Questions go to the one assistant (the floating Ask AI button). */
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { useResource, type Insights, type MatchExperience } from './api';
import { openAssistant } from '@/ai/Assistant';

/** Any "Ask AI" on a match opens the one assistant. */
export const askAbout = (text: string) => openAssistant(text);

/** What the analyst makes of the match so far, as cards; the Commentary tab opens with these. */
export function AnalystCards({ data }: { data: MatchExperience }) {
  const insights = useResource<Insights>(data.resources.ai, 'insights', data.revision);
  const list = insights.data?.insights ?? [];
  if (!insights.data?.summary && !list.length && !data.aiSummary) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{insights.data?.title ?? data.aiSummary?.title ?? 'Match analyst'}</Text>
      {insights.data?.summary || data.aiSummary?.summary ? <Text style={styles.answer}>{insights.data?.summary ?? data.aiSummary?.summary}</Text> : null}
      {list.map(i => <Text key={i.id} style={styles.muted}><Text style={styles.strong}>{i.title}. </Text>{i.description}</Text>)}
    </View>
  );
}

const AI = '#A56BFF';

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: AI, padding: spacing.l, gap: spacing.m },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  badge: { color: '#C4A0FF', borderWidth: 1, borderColor: AI, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 4, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 0.6 },
  you: { alignSelf: 'flex-end', backgroundColor: colors.brand, borderRadius: radius.md, paddingHorizontal: spacing.m, paddingVertical: spacing.s, maxWidth: '85%' },
  youText: { color: colors.textInverse, fontSize: sizes.m, fontWeight: '600' },
  bubble: { backgroundColor: colors.ink, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: spacing.s },
  answer: { color: colors.text, fontSize: sizes.m, lineHeight: 22 },
  muted: { color: colors.textMuted, fontSize: sizes.s },
  strong: { color: colors.text, fontWeight: '800' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  dots: { color: AI, letterSpacing: 4 },
  label: { color: colors.textMuted, fontSize: sizes.xs, letterSpacing: 0.8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  chip: { borderWidth: 1, borderColor: AI, borderRadius: radius.md, paddingHorizontal: spacing.m, paddingVertical: spacing.s },
  chipText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  inputRow: { flexDirection: 'row', gap: spacing.s },
  input: { flex: 1, minHeight: 44, color: colors.text, fontSize: sizes.m, backgroundColor: colors.void, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.m },
  send: { minHeight: 44, paddingHorizontal: spacing.l, borderRadius: radius.md, backgroundColor: AI, alignItems: 'center', justifyContent: 'center' },
  sendText: { color: colors.text, fontWeight: '800' },
  retry: { alignSelf: 'flex-start', borderWidth: 1, borderColor: colors.live, borderRadius: radius.md, paddingHorizontal: spacing.l, paddingVertical: spacing.s },
  retryText: { color: colors.live, fontWeight: '800' },
});
