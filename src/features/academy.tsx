/** Academy: public lessons and the library from clubs and coaches, your learning, and the organisations you belong to. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Text } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Chip, Empty, Field, Heading, Loading, Muted, Problem, Wrap } from '@/components/ui';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { colors, sizes } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Step { id: string; type: string; prompt?: string; quiz?: { options: string[] } }
interface Lesson { id: string; title: string; summary?: string | null; sport?: string | null; level?: string | null; steps: Step[]; passMark?: number }
interface Progress { lessonId: string; done: string[]; total: number; score: number | null; completed: boolean; passed: boolean; feedback?: { correct: boolean; explain?: string | null } | null }
interface Learning extends Progress { lesson: { id: string; title: string; sport?: string | null } }
interface Org { id: string; name: string; kind: string; plan: string; myRole?: string | null }
interface Item { id: string; title: string; kind: string; sport?: string | null; orgName?: string | null; attribution?: string | null }

const TABS = ['Lessons', 'My learning', 'Library', 'My groups'] as const;
type Tab = (typeof TABS)[number];
const pct = (p: { done: string[]; total: number }) => (p.total ? Math.round((p.done.length / p.total) * 100) : 0);

function LessonView({ id, onBack }: { id: string; onBack: () => void }) {
  const { signedIn } = useSession();
  const qc = useQueryClient();
  const lesson = useQuery({ queryKey: ['academy', 'lesson', id], queryFn: () => api<Lesson>(`/academy/lessons/${enc(id)}`) });
  const learning = useQuery({ queryKey: ['academy', 'me'], enabled: signedIn, queryFn: () => api<{ items?: Learning[] } | Learning[]>('/academy/me/learning') });
  const rows = Array.isArray(learning.data) ? learning.data : learning.data?.items ?? [];
  const [local, setLocal] = useState<Progress>();
  const progress = local ?? rows.find(r => r.lessonId === id);
  const after = (p: Progress) => { setLocal(p); qc.invalidateQueries({ queryKey: ['academy', 'me'] }); };
  const enrol = useMutation({ mutationFn: () => api<Progress>(`/academy/lessons/${enc(id)}/enrol`, { body: {} }), onSuccess: after });
  const finish = useMutation({
    mutationFn: (v: { step: string; answer?: number }) => api<Progress>(`/academy/lessons/${enc(id)}/steps/${enc(v.step)}/complete`, { body: v.answer == null ? {} : { answer: v.answer } }),
    onSuccess: after,
  });
  if (lesson.isLoading) return <Loading />;
  const l = lesson.data;
  return (
    <>
      <Button secondary label={tr('BACK TO LESSONS')} onPress={onBack} />
      <Problem error={lesson.error ?? enrol.error ?? finish.error} />
      {l ? (
        <>
          <Heading>{l.title}</Heading>
          {l.summary ? <Muted>{l.summary}</Muted> : null}
          {progress ? <Muted>{`${pct(progress)}% ${tr('done')}${progress.score != null ? ` · ${tr('quiz score')} ${Math.round(progress.score * 100)}%` : ''}${progress.completed ? ` · ${progress.passed ? tr('Passed') : tr('Finished, below the pass mark')}` : ''}`}</Muted>
            : <Button label={tr('ENROL IN THIS LESSON')} busy={enrol.isPending} onPress={() => enrol.mutate()} />}
          {progress?.feedback ? <Muted>{`${progress.feedback.correct ? tr('Correct.') : tr('Not quite.')} ${progress.feedback.explain ?? ''}`}</Muted> : null}
          {l.steps.map((s, n) => {
            const done = progress?.done.includes(s.id);
            return (
              <Card key={s.id} title={`${n + 1}. ${s.prompt || tr(s.type)}`} detail={done ? tr('Done') : tr(s.type)}>
                {s.type === 'quiz' && s.quiz ? (
                  <Wrap>{s.quiz.options.map((o, i) => <Chip key={i} label={o} disabled={!progress || finish.isPending} onPress={() => finish.mutate({ step: s.id, answer: i })} />)}</Wrap>
                ) : !done ? <Button secondary label={tr('MARK AS DONE')} disabled={!progress} busy={finish.isPending && finish.variables?.step === s.id} onPress={() => finish.mutate({ step: s.id })} /> : null}
              </Card>
            );
          })}
          {!progress && signedIn ? <Muted>{tr('Enrol to track your steps.')}</Muted> : null}
        </>
      ) : null}
    </>
  );
}

export default function Academy(_: FeatureProps) {
  const { signedIn } = useSession();
  const [tab, setTab] = useState<Tab>('Lessons');
  const [open, setOpen] = useState<string>();
  const lessons = useQuery({ queryKey: ['academy', 'lessons'], queryFn: () => api<{ items?: Lesson[] } | Lesson[]>('/academy/lessons') });
  const library = useQuery({ queryKey: ['academy', 'library'], enabled: tab === 'Library', queryFn: () => api<{ items: Item[] }>('/academy/library') });
  const mine = useQuery({ queryKey: ['academy', 'me'], enabled: signedIn && tab === 'My learning', queryFn: () => api<{ items?: Learning[] } | Learning[]>('/academy/me/learning') });
  const orgs = useQuery({ queryKey: ['academy', 'orgs'], enabled: signedIn && tab === 'My groups', queryFn: () => api<{ items: Org[] }>('/academy/orgs') });
  const [code, setCode] = useState('');
  const qc = useQueryClient();
  const join = useMutation({ mutationFn: () => api('/academy/orgs/join', { body: { code: code.trim() } }), onSuccess: () => { setCode(''); qc.invalidateQueries({ queryKey: ['academy', 'orgs'] }); } });
  if (open) return <LessonView id={open} onBack={() => setOpen(undefined)} />;
  const list = <T,>(d: { items?: T[] } | T[] | undefined): T[] => (Array.isArray(d) ? d : d?.items ?? []);
  const lessonRows = list<Lesson>(lessons.data);
  const learnRows = list<Learning>(mine.data);
  return (
    <>
      <Muted>{tr('Short lessons, drills and film from clubs and coaches. Open a lesson, enrol, answer the quizzes and track your progress.')}</Muted>
      <Wrap>{TABS.map(t => <Chip key={t} label={tr(t)} on={tab === t} onPress={() => setTab(t)} />)}</Wrap>
      {tab === 'Lessons' ? (
        <>
          {lessons.isLoading ? <Loading /> : null}
          <Problem error={lessons.error} />
          {lessons.data && !lessonRows.length ? <Empty>{tr('No public lessons yet. Clubs and coaches add them here.')}</Empty> : null}
          {lessonRows.map(l => (
            <Card key={l.id} title={l.title} detail={[l.sport, l.level, `${l.steps.length} ${tr('steps')}`].filter(Boolean).join(' · ')} onPress={() => setOpen(l.id)}>
              {l.summary ? <Muted>{l.summary}</Muted> : null}
            </Card>
          ))}
        </>
      ) : null}
      {tab === 'My learning' ? (
        !signedIn ? <Muted>{tr('Sign in to see your lessons.')}</Muted> : (
          <>
            {mine.isLoading ? <Loading /> : null}
            <Problem error={mine.error} />
            {mine.data && !learnRows.length ? <Empty>{tr('You have not started a lesson. Open one under Lessons and enrol.')}</Empty> : null}
            {learnRows.map(p => (
              <Card key={p.lessonId} title={p.lesson.title} detail={`${pct(p)}% · ${p.completed ? (p.passed ? tr('Passed') : tr('Finished')) : tr('In progress')}`} onPress={() => setOpen(p.lessonId)} />
            ))}
          </>
        )
      ) : null}
      {tab === 'Library' ? (
        <>
          {library.isLoading ? <Loading /> : null}
          <Problem error={library.error} />
          {library.data && !library.data.items.length ? <Empty>{tr('The library is empty right now.')}</Empty> : null}
          {(library.data?.items ?? []).map(i => (
            <Card key={i.id} title={i.title} detail={[tr(i.kind), i.sport, i.orgName].filter(Boolean).join(' · ')}>
              {i.attribution ? <Text style={{ color: colors.textDim, fontSize: sizes.xs }}>{i.attribution}</Text> : null}
            </Card>
          ))}
        </>
      ) : null}
      {tab === 'My groups' ? (
        !signedIn ? <Muted>{tr('Sign in to see your clubs and classes.')}</Muted> : (
          <>
            {orgs.isLoading ? <Loading /> : null}
            <Problem error={orgs.error ?? join.error} />
            {orgs.data && !orgs.data.items.length ? <Empty>{tr('You are not in a club or class yet. Enter the invite code your coach gave you.')}</Empty> : null}
            {(orgs.data?.items ?? []).map(o => <Card key={o.id} title={o.name} detail={[tr(o.kind), o.myRole && tr(o.myRole)].filter(Boolean).join(' · ')} />)}
            <Heading>{tr('Join with a code')}</Heading>
            <FieldCode value={code} onChange={setCode} />
            <Button label={tr('JOIN')} disabled={code.trim().length < 3} busy={join.isPending} onPress={() => join.mutate()} />
          </>
        )
      ) : null}
    </>
  );
}

function FieldCode({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Field label={tr('Invite code')} value={value} onChangeText={onChange} autoCapitalize="none" autoCorrect={false} />;
}
