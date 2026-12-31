/** The match brief: what our own records say before the match (head to head, form, players), a short AI preview written only from those facts,
 *  and questions made from the numbers, each with the reason and a one-tap "Make it". Drawn only when the server has a brief for this sport. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Heading, Muted, Problem, requireSignIn } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Fact { id: string; kind?: string; text: string; source?: string }
interface Brief { available: boolean; facts?: Fact[]; source?: string; note?: string }
interface Analysis { available?: boolean; text?: string; ai?: boolean; facts?: Fact[] }
interface Suggestion {
  templateId: string; question: string; why?: string; difficulty?: 'likely' | 'even' | 'stretch'; rewardPoints?: number;
  create: { method?: string; route: string; body: Record<string, unknown> };
}
const HARD: Record<string, string> = { likely: 'Likely', even: 'Even', stretch: 'Stretch' };

function Question({ s, matchId }: { s: Suggestion; matchId: string }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const make = useMutation({
    mutationFn: () => api(s.create.route, { method: (s.create.method ?? 'POST') as 'POST', body: { ...s.create.body, idempotencyKey: `${s.templateId}-${JSON.stringify(s.create.body.parameters)}` } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['match-games', matchId] }),
  });
  return (
    <View style={styles.card}>
      <View style={styles.between}>
        <Text style={styles.q}>{s.question}</Text>
        {s.difficulty ? <Text style={styles.tag}>{tr(HARD[s.difficulty] ?? s.difficulty)}</Text> : null}
      </View>
      {s.why ? <Muted>{s.why}</Muted> : null}
      <View style={styles.between}>
        {s.rewardPoints ? <Text style={styles.small}>{`${s.rewardPoints} ${tr('Play Points')}`}</Text> : <View />}
        <View style={{ width: 150 }}>
          <Button secondary label={make.isSuccess ? tr('MADE') : tr('MAKE IT')} busy={make.isPending} disabled={make.isSuccess} onPress={() => { if (requireSignIn(signedIn)) make.mutate(); }} />
        </View>
      </View>
      <Problem error={make.error} />
    </View>
  );
}

export function MatchBrief({ matchId, on = true }: { matchId: string; on?: boolean }) {
  const base = `/sports/matches/${encodeURIComponent(matchId)}/brief`;
  const brief = useQuery({ queryKey: ['brief', matchId], enabled: on && !!matchId, retry: false, staleTime: 60_000, queryFn: () => api<Brief>(base) });
  const ok = brief.data?.available === true;
  const analysis = useQuery({ queryKey: ['brief', matchId, 'analysis'], enabled: ok, retry: false, staleTime: 5 * 60_000, queryFn: () => api<Analysis>(`${base}/analysis`) });
  const questions = useQuery({ queryKey: ['brief', matchId, 'questions'], enabled: ok, retry: false, staleTime: 60_000, queryFn: () => api<{ items: Suggestion[] }>(`${base}/questions`) });
  if (!ok) return null;
  const facts = (analysis.data?.facts?.length ? analysis.data.facts : brief.data?.facts ?? []).slice(0, 6);
  const text = analysis.data?.text;
  const credit = brief.data?.source ?? facts.find(f => f.source)?.source;
  return (
    <View style={{ gap: spacing.s }}>
      <Heading>{tr('Match brief')}</Heading>
      {text ? <View style={styles.card}><Text style={styles.body}>{text}</Text>{analysis.data?.ai ? <Text style={styles.small}>{tr('Written by AI from the facts below.')}</Text> : null}</View> : null}
      {facts.map(f => <View key={f.id} style={styles.fact}><Text style={styles.body}>{f.text}</Text></View>)}
      {credit ? <Text style={styles.small}>{`${tr('Data')}: ${credit}`}</Text> : null}
      {questions.data?.items?.length ? (
        <>
          <Heading>{tr('Questions from the numbers')}</Heading>
          {questions.data.items.slice(0, 6).map((s, i) => <Question key={`${s.templateId}-${i}`} s={s} matchId={matchId} />)}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: spacing.s },
  fact: { borderLeftWidth: 3, borderLeftColor: colors.brand, paddingLeft: spacing.m, paddingVertical: 2 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.s },
  q: { flex: 1, color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  body: { color: colors.text, fontSize: sizes.m, lineHeight: 22 },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  tag: { color: colors.predict, fontSize: sizes.xs, fontWeight: '800', textTransform: 'uppercase' },
});
