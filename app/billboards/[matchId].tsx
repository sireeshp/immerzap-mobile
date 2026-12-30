/** Matchday billboards: spend Points on a short message shown on a live match. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useRouteParams } from '@/components/sheetContext';
import { api } from '@/api/http';
import { Button, Card, Chip, Field, Heading, Loading, Muted, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';

interface Slot { id?: string; slotId?: string; text?: string; kind?: string; displayName?: string; status?: string; endsAt?: string; points?: number; rejectReason?: string | null }
interface Listing { enabled: boolean; current: Slot[]; upcoming: Slot[]; offer: { pointsPerSlot: number; durationSeconds: number; slotsLeft: number; maxPerUser: number; kinds: { kind: string; label: string }[]; maxTextLength: number; notice?: string } }

function Body({ matchId }: { matchId: string }) {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['billboards', matchId], queryFn: () => api<Listing>(`/billboards?matchId=${enc(matchId)}`), refetchInterval: 15_000 });
  const mine = useQuery({ queryKey: ['billboards', 'mine', matchId], queryFn: () => api<{ items?: Slot[] } | Slot[]>(`/billboards/mine?matchId=${enc(matchId)}`).then(r => (Array.isArray(r) ? r : r.items ?? [])), retry: false });
  const [kind, setKind] = useState<string>();
  const [text, setText] = useState('');
  const claim = useMutation({
    mutationFn: () => api('/billboards/claim', { body: { matchId, claimId: `c${Date.now()}${Math.random().toString(36).slice(2, 8)}`, kind: kind ?? q.data!.offer.kinds[0]!.kind, text: text.trim() } }),
    onSuccess: () => { setText(''); client.invalidateQueries({ queryKey: ['billboards'] }); client.invalidateQueries({ queryKey: ['points'] }); },
  });
  if (q.isLoading) return <Loading />;
  if (!q.data) return <Problem error={q.error} />;
  const o = q.data.offer;
  if (!q.data.enabled) return <Muted>{tr('Billboards are not running right now.')}</Muted>;
  const k = kind ?? o.kinds[0]?.kind;
  return (
    <>
      <Muted>{`${tr('Show a short message on this live match for')} ${o.pointsPerSlot.toLocaleString()} ${tr('Points')}, ${tr('shown for')} ${o.durationSeconds} ${tr('seconds')}. ${o.slotsLeft} ${tr('slots left')}.`}</Muted>
      <Heading>{tr('On screen now')}</Heading>
      {!q.data.current.length ? <Muted>{tr('Nothing on screen right now.')}</Muted> : null}
      {q.data.current.map((s, n) => <Card key={s.id ?? s.slotId ?? n} title={s.text ?? ''} detail={s.displayName} />)}
      {q.data.upcoming.length ? <><Heading>{tr('Up next')}</Heading>{q.data.upcoming.map((s, n) => <Card key={s.id ?? s.slotId ?? n} title={s.text ?? ''} detail={s.displayName} />)}</> : null}

      <Heading>{tr('Claim a billboard')}</Heading>
      <Wrap>{o.kinds.map(x => <Chip key={x.kind} label={x.label} on={k === x.kind} onPress={() => setKind(x.kind)} />)}</Wrap>
      <Field label={tr('Your message')} value={text} onChangeText={setText} maxLength={o.maxTextLength} multiline />
      <Muted>{`${text.length} / ${o.maxTextLength}. ${tr('Checked before it is shown. No betting, prizes or cash words. Points are refunded if it is rejected.')}`}</Muted>
      <Button label={`${tr('CLAIM FOR')} ${o.pointsPerSlot.toLocaleString()} ${tr('POINTS')}`} busy={claim.isPending} disabled={!text.trim() || !k || o.slotsLeft < 1} onPress={() => claim.mutate()} />
      <Problem error={claim.error} />
      {claim.isSuccess ? <Muted>{tr('Claimed. It shows after it is checked.')}</Muted> : null}

      <Heading>{tr('My billboards')}</Heading>
      {!(mine.data ?? []).length ? <Muted>{tr('You have not claimed a billboard.')}</Muted> : null}
      {(mine.data ?? []).map((s, n) => <Card key={s.id ?? s.slotId ?? n} title={s.text ?? ''} detail={[s.status, s.rejectReason].filter(Boolean).join(' · ')} />)}
    </>
  );
}

export default function Billboards() {
  const { matchId } = useRouteParams<{ matchId: string }>();
  return <Screen title={tr('Matchday billboards')}><SignedIn why={tr('Sign in to claim a billboard.')}><Body matchId={decodeURIComponent(matchId ?? '')} /></SignedIn></Screen>;
}
