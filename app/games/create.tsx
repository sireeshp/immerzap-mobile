import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Chip, Field, Heading, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { tr } from '@/i18n/tr';

interface Catalog { types: string[]; draws: string[]; limits: { players: number; openGames: number; public: boolean } }
interface Question { label: string; type: 'select' | 'number'; options: string; answer: string }

const CLOSES = [['1 hour', 1], ['1 day', 24], ['3 days', 72], ['1 week', 168]] as const;
const blank = (): Question => ({ label: '', type: 'select', options: '', answer: '' });
const choices = (q: Question) => q.options.split(',').map(o => o.trim()).filter(Boolean);

function Create() {
  const client = useQueryClient();
  const catalog = useQuery({ queryKey: ['games-catalog'], queryFn: () => api<Catalog>('/games/catalog') });
  const [title, setTitle] = useState('');
  const [type, setType] = useState('');
  const [hours, setHours] = useState(24);
  const [questions, setQuestions] = useState([blank()]);
  const [draw, setDraw] = useState('');
  const [chips, setChips] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  useLeaveIfDisabled(catalog.error);

  const edit = (i: number, patch: Partial<Question>) => setQuestions(qs => qs.map((q, n) => (n === i ? { ...q, ...patch } : q)));
  const complete = !!title.trim() && !!type && (type === 'draw'
    ? !!draw
    : questions.every(q => q.label.trim() && (q.type === 'number' || choices(q).length >= 2) && (type !== 'quiz' || q.answer !== '')));

  async function create() {
    setBusy(true);
    setError(undefined);
    try {
      const asked = type === 'draw' ? [] : questions.map((q, i) => ({
        id: `q${i + 1}`, label: q.label.trim(), type: q.type, ...(q.type === 'select' ? { options: choices(q) } : {}),
      }));
      const game = await api<{ challengeId: string }>('/challenges', {
        body: {
          title: title.trim(), type, questions: asked,
          closesAt: new Date(Date.now() + hours * 3_600_000).toISOString(),
          entryChips: Number(chips) || 0, public: open,
          ...(type === 'draw' ? { game: draw } : {}),
          ...(type === 'quiz' ? { answerKey: Object.fromEntries(questions.map((q, i) => [`q${i + 1}`, q.type === 'number' ? Number(q.answer) : q.answer])) } : {}),
        },
      });
      await client.invalidateQueries({ queryKey: ['games'] });
      router.replace(`/games/${encodeURIComponent(game.challengeId)}` as Href);
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  if (catalog.isLoading) return <Loading />;
  if (catalog.data && !catalog.data.types.length) return <Muted>{tr('Games are not available in your region.')}</Muted>;

  return (
    <>
      <Problem error={catalog.error} />
      <Field label={tr('Title')} value={title} onChangeText={setTitle} maxLength={120} />
      <Wrap>{catalog.data?.types.map(t => <Chip key={t} label={t} on={type === t} onPress={() => setType(t)} />)}</Wrap>
      <Heading>{tr('Entries close in')}</Heading>
      <Wrap>{CLOSES.map(([label, h]) => <Chip key={h} label={label} on={hours === h} onPress={() => setHours(h)} />)}</Wrap>

      {type === 'draw' ? (
        <Wrap>{catalog.data?.draws.map(d => <Chip key={d} label={d} on={draw === d} onPress={() => setDraw(d)} />)}</Wrap>
      ) : type ? (
        <>
          {questions.map((q, i) => (
            <Card key={i} title={`Question ${i + 1}`}>
              <Field value={q.label} onChangeText={label => edit(i, { label })} placeholder={tr('Who scores first?')} maxLength={200} />
              <Wrap>
                <Chip label={tr('Choices')} on={q.type === 'select'} onPress={() => edit(i, { type: 'select', answer: '' })} />
                <Chip label={tr('Number')} on={q.type === 'number'} onPress={() => edit(i, { type: 'number', answer: '' })} />
              </Wrap>
              {q.type === 'select' ? <Field label={tr('Choices, separated by commas')} value={q.options} onChangeText={options => edit(i, { options, answer: '' })} /> : null}
              {type === 'quiz' && q.type === 'number' ? <Field label={tr('Right answer')} value={q.answer} onChangeText={answer => edit(i, { answer })} keyboardType="numeric" /> : null}
              {type === 'quiz' && q.type === 'select' ? (
                <Wrap>{choices(q).map(o => <Chip key={o} label={o} on={q.answer === o} onPress={() => edit(i, { answer: o })} />)}</Wrap>
              ) : null}
              {questions.length > 1 ? <Button secondary label={tr('REMOVE')} onPress={() => setQuestions(qs => qs.filter((_, n) => n !== i))} /> : null}
            </Card>
          ))}
          {questions.length < 20 ? <Button secondary label={tr('ADD QUESTION')} onPress={() => setQuestions(qs => [...qs, blank()])} /> : null}
        </>
      ) : null}

      <Field label={tr('Entry in play chips (optional)')} value={chips} onChangeText={t => setChips(t.replace(/\D/g, ''))} keyboardType="number-pad" />
      {catalog.data?.limits.public ? <Wrap><Chip label={tr('Public game')} on={open} onPress={() => setOpen(!open)} /></Wrap> : null}
      {catalog.data ? <Muted>{tr('Your plan: up to')} {catalog.data.limits.players} {tr('players,')} {catalog.data.limits.openGames} {tr('open games.')}</Muted> : null}
      <Problem error={error} />
      <Button label={tr('CREATE')} busy={busy} disabled={!complete} onPress={create} />
    </>
  );
}

export default function CreateGameScreen() {
  return (
    <Screen title={tr('Create a game')} chips>
      <SignedIn why={tr('Sign in to create a game.')}><Create /></SignedIn>
    </Screen>
  );
}
