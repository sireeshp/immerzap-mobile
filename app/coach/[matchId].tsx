/** AI Coach: why your picks on a match landed or missed, from your own numbers. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouteParams } from '@/components/sheetContext';
import { api } from '@/api/http';
import { Button, Card, Heading, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';

type Line = string | { text?: string; label?: string; title?: string; detail?: string };
const line = (l: Line) => (typeof l === 'string' ? l : [l.title ?? l.label ?? l.text, l.detail].filter(Boolean).join(': '));
interface Report {
  ready: boolean; message?: string; access: 'full' | 'teaser' | 'none'; headline?: string; teaser?: string; unlock?: { credits?: number; canUnlock?: boolean; included?: boolean; message?: string };
  record?: Record<string, unknown>; report?: { wentRight?: Line[]; wentWrong?: Line[]; notes?: Line[]; patterns?: Line[]; tip?: Line | null; narrative?: string; basis?: string };
}

function Body({ matchId }: { matchId: string }) {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['coach', matchId], retry: false, queryFn: () => api<Report>(`/coach/matches/${enc(matchId)}`) });
  const unlock = useMutation({ mutationFn: () => api(`/coach/matches/${enc(matchId)}/unlock`, { method: 'POST' }), onSuccess: () => { client.invalidateQueries({ queryKey: ['coach'] }); client.invalidateQueries({ queryKey: ['points'] }); } });
  const sum = useQuery({ queryKey: ['coach', 'summary'], retry: false, queryFn: () => api<{ decided?: number; correct?: number; accuracyPercent?: number }>('/coach/summary') });
  if (q.isLoading) return <Loading />;
  const r = q.data;
  return (
    <>
      <Muted>{tr('Why your picks landed or missed, from your own numbers.')}</Muted>
      {sum.data?.decided ? <Card title={`${sum.data.accuracyPercent ?? 0}% ${tr('right overall')}`} detail={`${sum.data.correct ?? 0} ${tr('of')} ${sum.data.decided} ${tr('settled picks')}`} /> : null}
      <Problem error={q.error} />
      {r && !r.ready ? <Muted>{r.message ?? tr('Your coach report opens once your picks on this match are settled.')}</Muted> : null}
      {r?.ready ? (
        <>
          {r.headline ? <Heading>{r.headline}</Heading> : null}
          {r.access === 'teaser' ? (
            <>
              {r.teaser ? <Muted>{r.teaser}</Muted> : null}
              <Muted>{r.unlock?.message ?? tr('Pro and VIP get every report.')}</Muted>
              <Button label={r.unlock?.credits ? `${tr('UNLOCK FOR')} ${r.unlock.credits} ${tr('CREDITS')}` : tr('UNLOCK THIS REPORT')} busy={unlock.isPending} onPress={() => unlock.mutate()} />
              <Problem error={unlock.error} />
            </>
          ) : r.report ? (
            <>
              {r.report.narrative ? <Muted>{r.report.narrative}</Muted> : null}
              {(r.report.wentRight ?? []).length ? <><Heading>{tr('What went right')}</Heading>{r.report.wentRight!.map((l, n) => <Card key={n} title={line(l)} />)}</> : null}
              {(r.report.wentWrong ?? []).length ? <><Heading>{tr('What went wrong')}</Heading>{r.report.wentWrong!.map((l, n) => <Card key={n} title={line(l)} />)}</> : null}
              {(r.report.patterns ?? []).length ? <><Heading>{tr('Patterns')}</Heading>{r.report.patterns!.map((l, n) => <Card key={n} title={line(l)} />)}</> : null}
              {r.report.tip ? <Card title={tr('Tip')} detail={line(r.report.tip)} /> : null}
              {r.report.basis ? <Muted>{r.report.basis}</Muted> : null}
            </>
          ) : null}
        </>
      ) : null}
    </>
  );
}

export default function Coach() {
  const { matchId } = useRouteParams<{ matchId: string }>();
  return <Screen title={tr('AI Coach')}><SignedIn why={tr('Sign in to see your coach report.')}><Body matchId={decodeURIComponent(matchId ?? '')} /></SignedIn></Screen>;
}
