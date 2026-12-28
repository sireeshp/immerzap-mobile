/** Ask AI as a conversation: your question, the answer with the facts it used, where they came from, and what to ask next. */
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from '@/api/http';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { ChartView } from './Charts';
import { showTab } from './Tabs';
import { useResource, type Chart, type Chat, type Insights, type MatchExperience } from './api';
import { tr } from '@/i18n/tr';

/** Other parts of the screen ("Ask AI about this matchup") hand a question to the conversation here. */
let wanted: { text: string; n: number } | null = null;
const listeners = new Set<() => void>();
// A question is sent once, by whichever Ask AI is on screen when it arrives (the tab may open only after the button is pressed).
let consumed = 0;
export const askAbout = (text: string) => { wanted = { text, n: (wanted?.n ?? 0) + 1 }; showTab('ai'); listeners.forEach(l => l()); };
const useWanted = () => useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, () => wanted, () => wanted);

type Turn = { id: number; q: string; a?: Chat; error?: string };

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

export function AskAi({ data }: { data: MatchExperience }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState('');
  const next = useRef(1);
  const card = useRef<{ scrollIntoView?: (o: object) => void } | null>(null);
  const insights = useResource<Insights>(data.resources.ai, 'insights', data.revision);
  const charts = useResource<{ charts: Chart[] }>(data.resources.charts, 'charts', data.revision);
  const ask = useMutation({
    mutationFn: ({ question }: { id: number; question: string }) => api<Chat>(data.resources.chat!, { body: { question, context: {} } }),
    onSuccess: (a, v) => setTurns(t => t.map(x => (x.id === v.id ? { ...x, a } : x))),
    onError: (e, v) => setTurns(t => t.map(x => (x.id === v.id ? { ...x, error: e instanceof Error ? e.message : 'No answer' } : x))),
  });
  const send = (text: string) => {
    const question = text.trim();
    if (!question) return;
    const id = next.current++;
    setTurns(t => [...t, { id, q: question }]);
    setQ('');
    ask.mutate({ id, question });
    // The conversation can be far below the bar the question was typed in: bring it into view so the answer is seen arriving.
    setTimeout(() => card.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }), 150);
  };
  const w = useWanted();
  useEffect(() => { if (w && w.n > consumed) { consumed = w.n; send(w.text); } });

  const last = turns[turns.length - 1]?.a;
  const chips = last?.followUpQuestions ?? insights.data?.suggestedQuestions?.map(x => x.text) ?? [];
  return (
    <View ref={card as never} style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>{tr('Match analyst')}</Text>
        <Text style={styles.badge}>{tr('GROUNDED')}</Text>
      </View>
      {!turns.length && insights.data?.insights?.length ? (
        <View style={{ gap: 6 }}>
          {insights.data.summary ? <Text style={styles.answer}>{insights.data.summary}</Text> : null}
          {insights.data.insights.slice(0, 3).map(i => <Text key={i.id} style={styles.muted}><Text style={styles.strong}>{i.title}. </Text>{i.description}</Text>)}
        </View>
      ) : null}
      <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: spacing.m }} nestedScrollEnabled>
        {turns.map(t => (
          <View key={t.id} style={{ gap: spacing.s }}>
            <View style={styles.you}><Text style={styles.youText}>{t.q}</Text></View>
            {!t.a && !t.error ? <View style={styles.bubble}><Text style={styles.dots}>● ● ●</Text><Text style={styles.small}>{tr('Thinking')}</Text></View> : null}
            {t.error ? (
              <View style={[styles.bubble, { borderColor: colors.live }]}>
                <Text style={styles.strong}>{tr('We couldn\'t get an answer')}</Text>
                <Text style={styles.muted}>{tr('Your question is saved.')}</Text>
                <Pressable accessibilityRole="button" style={styles.retry} onPress={() => { setTurns(x => x.map(y => (y.id === t.id ? { ...y, error: undefined } : y))); ask.mutate({ id: t.id, question: t.q }); }}><Text style={styles.retryText}>{tr('Retry')}</Text></Pressable>
              </View>
            ) : null}
            {t.a ? (
              <View style={styles.bubble}>
                <Text style={styles.answer}>{t.a.answer}</Text>
                {t.a.attachments?.filter(a => a.type === 'chart').map(a => {
                  const c = charts.data?.charts.find(x => x.chartId === a.chartId);
                  return c ? <ChartView key={a.chartId} chart={c} /> : null;
                })}
                <Text style={styles.small}>{t.a.sources?.length ? `Source: ${t.a.sources.map(s => s.label).join(', ')}` : ''}{t.a.sources?.some(s => /cricsheet/i.test(s.label)) ? ' — Cricsheet (cricsheet.org), ODC-By' : ''}{t.a.asOf ? `  ${new Date(t.a.asOf).toLocaleTimeString()}` : ''}</Text>
                {t.a.notice ? <Text style={styles.small}>{t.a.notice}</Text> : null}
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>
      {chips.length ? <Text style={styles.label}>{turns.length ? tr('FOLLOW-UPS') : tr('TRY ASKING')}</Text> : null}
      <View style={styles.chips}>{chips.slice(0, 4).map(c => <Pressable key={c} style={styles.chip} onPress={() => send(c)} accessibilityRole="button"><Text style={styles.chipText}>{c}</Text></Pressable>)}</View>
      <View style={styles.inputRow}>
        <TextInput value={q} onChangeText={setQ} placeholder={tr('Ask about this match')} placeholderTextColor={colors.textDim} style={styles.input} onSubmitEditing={() => send(q)} accessibilityLabel={tr('Ask about this match')} />
        <Pressable accessibilityRole="button" style={styles.send} onPress={() => send(q)}><Text style={styles.sendText}>{tr('Send')}</Text></Pressable>
      </View>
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
