/** AI Coach on its own: the patterns across every pick you have settled. A single match's report opens from that match. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Body, Button, Card, Empty, go, Heading, Loading, Muted, Problem, SignedIn } from '@/components/ui';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Pattern { label?: string; dimension?: string; value?: string; n?: number; hits?: number; rate?: number; gap?: number; [k: string]: unknown }
interface Summary { access: 'full' | 'teaser'; decided: number; correct: number; accuracyPercent: number; teaser?: string; weaknesses?: Pattern[]; strengths?: Pattern[]; tip?: unknown; includedWith?: string[] }
const text = (v: unknown): string => (typeof v === 'string' ? v : v && typeof v === 'object' ? String((v as { text?: string; label?: string; title?: string }).text ?? (v as { label?: string }).label ?? (v as { title?: string }).title ?? '') : '');
const detail = (p: Pattern) => [typeof p.n === 'number' && typeof p.hits === 'number' ? `${p.hits} ${tr('of')} ${p.n} ${tr('right')}` : '', typeof p.rate === 'number' ? `${Math.round(p.rate <= 1 ? p.rate * 100 : p.rate)}%` : ''].filter(Boolean).join(' · ');

function Body_() {
  const q = useQuery({ queryKey: ['coach', 'summary'], retry: false, queryFn: () => api<Summary>('/coach/summary') });
  if (q.isLoading) return <Loading />;
  const s = q.data;
  return (
    <>
      <Problem error={q.error} />
      {s && !s.decided ? <Empty>{tr('Make a few picks. Your coach reads them once they are settled.')}</Empty> : null}
      {s?.decided ? (
        <>
          <Card title={`${s.accuracyPercent}% ${tr('right overall')}`} detail={`${s.correct} ${tr('of')} ${s.decided} ${tr('settled picks')}`} />
          {s.access === 'teaser' ? (
            <>
              <Muted>{s.teaser}</Muted>
              <Button label={tr('SEE PLANS')} onPress={() => go('/account/plans')} />
            </>
          ) : (
            <>
              {(s.strengths ?? []).length ? <><Heading>{tr('Where you are strong')}</Heading>{s.strengths!.map((p, n) => <Card key={n} title={p.label ?? ''} detail={detail(p)} />)}</> : null}
              {(s.weaknesses ?? []).length ? <><Heading>{tr('Where you slip')}</Heading>{s.weaknesses!.map((p, n) => <Card key={n} title={p.label ?? ''} detail={detail(p)} />)}</> : null}
              {!(s.strengths ?? []).length && !(s.weaknesses ?? []).length ? <Muted>{tr('No pattern stands out yet. It needs more settled picks.')}</Muted> : null}
              {text(s.tip) ? <Card title={tr('Tip')} detail={text(s.tip)} /> : null}
            </>
          )}
        </>
      ) : null}
      <Muted>{tr('For the story of one match, open it and tap AI Coach.')}</Muted>
    </>
  );
}

export default function Coach(_: FeatureProps) {
  return (
    <>
      <Body>{tr('Your coach reads every pick you have settled and tells you where you are strong and where you slip.')}</Body>
      <SignedIn why={tr('Sign in to see your coach.')}><Body_ /></SignedIn>
    </>
  );
}
