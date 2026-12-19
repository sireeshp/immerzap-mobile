/** The questions of a game, shared by friends' games and paid-entry games. */
import { Card, Chip, Field, Wrap } from '@/components/ui';

export interface Question { id: string; label: string; type: 'select' | 'number'; options?: string[] }

export function Questions({ questions, value, onChange }: {
  questions: Question[]; value: (q: Question) => string; onChange: (id: string, value: string) => void;
}) {
  return (
    <>
      {questions.map(q => (
        <Card key={q.id} title={q.label}>
          {q.type === 'number' ? (
            <Field value={value(q)} onChangeText={t => onChange(q.id, t)} keyboardType="numeric" />
          ) : (
            <Wrap>{q.options?.map(o => <Chip key={o} label={o} on={value(q) === o} onPress={() => onChange(q.id, o)} />)}</Wrap>
          )}
        </Card>
      ))}
    </>
  );
}

export const typedAnswers = (questions: Question[], value: (q: Question) => string) =>
  Object.fromEntries(questions.map(q => [q.id, q.type === 'number' ? Number(value(q)) : value(q)]));
