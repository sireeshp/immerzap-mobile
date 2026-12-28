/** Game-show screens drawn like a game: a quiz card with lettered answers, colour lights, and a race track. */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { label } from './api';
import { tr } from '@/i18n/tr';

const ANSWER = ['#e5484d', '#3e63dd', '#30a46c', '#f5a524', '#8e4ec6', '#12a594'];
const LETTERS = 'ABCDEF';
const SURE = [['Unsure', 'x1'], ['Fairly sure', 'x2'], ['Certain', 'x3']] as const;

/** A question and its answers as big lettered colour buttons; "confidence" games ask how sure first. */
export function QuizCard({ question, options, busy, confidence, meter, onPick }: {
  question?: string; options: string[]; busy: boolean; confidence?: boolean; meter?: number; onPick: (index: number, confidence?: number) => void;
}) {
  const [sure, setSure] = useState(1);
  return (
    <View style={{ gap: spacing.m }}>
      {meter !== undefined ? (
        <View><Text style={styles.small}>{tr('Meter')} {meter}/100</Text><View style={styles.bar}><View style={[styles.fill, { width: `${Math.max(0, Math.min(100, meter))}%` }]} /></View></View>
      ) : null}
      {question ? <View style={styles.question}><Text style={styles.questionText}>{question}</Text></View> : null}
      {confidence ? (
        <View>
          <Text style={styles.small}>{tr('How sure are you? A wrong answer costs what a right one wins.')}</Text>
          <View style={styles.sure}>
            {SURE.map(([name, mult], i) => (
              <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected: sure === i + 1 }} onPress={() => setSure(i + 1)} style={[styles.sureBtn, sure === i + 1 && styles.sureOn]}>
                <Text style={[styles.sureText, sure === i + 1 && styles.sureTextOn]}>{tr(name)}</Text>
                <Text style={[styles.small, sure === i + 1 && styles.sureTextOn]}>{mult}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      <View style={{ gap: spacing.s }}>
        {options.map((o, i) => (
          <Pressable key={`${o}-${i}`} accessibilityRole="button" disabled={busy} onPress={() => onPick(i, confidence ? sure : undefined)}
            style={({ pressed }) => [styles.answer, { backgroundColor: ANSWER[i % ANSWER.length], opacity: busy ? 0.6 : pressed ? 0.85 : 1 }]}>
            <View style={styles.letter}><Text style={styles.letterText}>{LETTERS[i] ?? i + 1}</Text></View>
            <Text style={styles.answerText}>{label(o)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const LIGHT: Record<string, string> = { red: '#e5484d', green: '#30a46c', blue: '#3e63dd', yellow: '#f5a524' };

/** Pick a light: each is a big glowing circle. */
export function Lights({ options, floor, standing, busy, onPick }: { options: string[]; floor?: number; standing?: number; busy: boolean; onPick: (o: string) => void }) {
  return (
    <View style={{ gap: spacing.m, alignItems: 'center' }}>
      <Text style={styles.small}>{tr('Floor')} {floor} · {standing} {tr('standing')}</Text>
      <View style={styles.lights}>
        {options.map(o => (
          <Pressable key={o} accessibilityRole="button" accessibilityLabel={o} disabled={busy} onPress={() => onPick(o)}
            style={({ pressed }) => [styles.light, { backgroundColor: LIGHT[o] ?? colors.brand, shadowColor: LIGHT[o] ?? colors.brand, opacity: busy ? 0.6 : pressed ? 0.8 : 1 }]}>
            <Text style={styles.lightText}>{label(o)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** The runners in their lanes; tap a lane to back that horse. Form is drawn as a bar. */
export function Track({ runners, busy, onPick, finish }: { runners: { name: string; form: number; odds?: number }[]; busy: boolean; onPick: (i: number) => void; finish?: number[] }) {
  const best = Math.max(1, ...runners.map(r => Number(r.form) || 0));
  return (
    <View style={styles.track}>
      {runners.map((r, i) => {
        const place = finish ? finish.indexOf(i) + 1 : 0;
        return (
          <Pressable key={`${r.name}-${i}`} accessibilityRole="button" accessibilityLabel={`${r.name}, form ${r.form}`} disabled={busy} onPress={() => onPick(i)} style={styles.lane}>
            <View style={[styles.num, { backgroundColor: ANSWER[i % ANSWER.length] }]}><Text style={styles.letterText}>{i + 1}</Text></View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.answerText} numberOfLines={1}>{r.name}{place ? `  ·  #${place}` : ''}</Text>
              <View style={styles.bar}><View style={[styles.fill, { width: `${Math.round(((Number(r.form) || 0) / best) * 100)}%`, backgroundColor: ANSWER[i % ANSWER.length] }]} /></View>
            </View>
            <Text style={styles.back}>{r.odds ? `${r.odds}x` : tr('BACK')}</Text>
          </Pressable>
        );
      })}
      <View style={styles.finishLine} pointerEvents="none" />
    </View>
  );
}

const styles = StyleSheet.create({
  small: { color: colors.textMuted, fontSize: sizes.xs + 1 },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden', marginTop: 4 },
  fill: { height: 8, backgroundColor: colors.brand },
  question: { padding: spacing.l, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderHi },
  questionText: { color: colors.text, fontSize: sizes.l, fontWeight: '800', textAlign: 'center' },
  sure: { flexDirection: 'row', gap: spacing.s, marginTop: spacing.s },
  sureBtn: { flex: 1, alignItems: 'center', paddingVertical: spacing.s, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  sureOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  sureText: { color: colors.text, fontWeight: '700', fontSize: sizes.s },
  sureTextOn: { color: colors.textInverse },
  answer: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, paddingVertical: spacing.m, paddingHorizontal: spacing.m, borderRadius: radius.lg, minHeight: 56 },
  letter: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'center', justifyContent: 'center' },
  letterText: { color: '#fff', fontWeight: '900', fontSize: sizes.m },
  answerText: { color: '#fff', fontWeight: '800', fontSize: sizes.m, flexShrink: 1 },
  lights: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.l, justifyContent: 'center' },
  light: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.8, shadowRadius: 16, shadowOffset: { width: 0, height: 0 }, elevation: 8 },
  lightText: { color: '#fff', fontWeight: '900', fontSize: sizes.m },
  track: { gap: 6, padding: spacing.s, borderRadius: radius.lg, backgroundColor: '#14301c', borderWidth: 1, borderColor: '#2c6b3f' },
  lane: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, paddingVertical: spacing.s, paddingHorizontal: spacing.s, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.06)' },
  num: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  back: { color: '#fff', fontWeight: '900', fontSize: sizes.s },
  finishLine: { position: 'absolute', right: 10, top: 0, bottom: 0, width: 3, backgroundColor: '#ffffff55' },
});
