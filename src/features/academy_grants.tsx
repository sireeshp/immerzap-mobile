/** Academy grants: season leaderboard winners give a grant (seats, film-room access, kit vouchers) to a verified youth club, coach or player. No money goes to a player. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Chip, Empty, Field, go, Heading, Loading, Muted, Problem, Wrap } from '@/components/ui';
import { when } from '@/social/api';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Grant {
  grantId: string; season: string; rank?: number | null; status: 'issued' | 'assigned' | 'expired'; sponsor?: string | null;
  unlocks?: Record<string, number> | null; expiresAt?: string | null; daysLeft?: number; assignedTo?: { kind: string; id: string; name?: string } | null;
  fulfilment?: { id: string; label?: string; qty?: number; status: string }[];
}
interface Target { kind: 'athlete' | 'org'; id: string; name?: string; orgKind?: string; sport?: string | null; country?: string | null; city?: string | null; bio?: string | null }
interface Patronage { badge: string; season: string; since: string; target: Target }

const UNLOCK: Record<string, string> = { clubSeats: 'club seats', filmRoomDays: 'days of film room', kitVouchers: 'kit vouchers' };
const unlocks = (u?: Record<string, number> | null) => Object.entries(u ?? {}).filter(([, v]) => v > 0).map(([k, v]) => `${v} ${tr(UNLOCK[k] ?? k)}`).join(' · ');

function GrantCard({ g, onPick }: { g: Grant; onPick: () => void }) {
  const detail = [g.season, g.rank ? `${tr('rank')} ${g.rank}` : null, g.sponsor, tr(g.status)].filter(Boolean).join(' · ');
  return (
    <Card title={unlocks(g.unlocks) || tr('Sponsor grant')} detail={detail}>
      {g.status === 'issued' ? <Muted>{`${tr('Give it to a club, coach or player within')} ${g.daysLeft ?? 0} ${tr('days')}${g.expiresAt ? ` (${when(g.expiresAt)})` : ''}. ${tr('You can give it once.')}`}</Muted> : null}
      {g.status === 'assigned' ? <Muted>{`${tr('Given to')} ${g.assignedTo?.name ?? ''}`}</Muted> : null}
      {g.status === 'expired' ? <Muted>{tr('This grant ran out before it was given.')}</Muted> : null}
      {(g.fulfilment ?? []).map(f => <Muted key={f.id}>{`${f.label ?? tr('Kit voucher')} ×${f.qty ?? 1}: ${tr(f.status)}`}</Muted>)}
      {g.status === 'issued' ? <Button label={tr('CHOOSE WHO GETS IT')} onPress={onPick} /> : null}
    </Card>
  );
}

function Picker({ grant, onDone }: { grant: Grant; onDone: () => void }) {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const found = useQuery({ queryKey: ['grants', 'targets', q, kind], queryFn: () => api<{ targets: Target[] }>(`/academy-grants/targets?q=${encodeURIComponent(q.trim())}&kind=${kind}`) });
  const give = useMutation({
    mutationFn: (t: Target) => api(`/academy-grants/grants/${encodeURIComponent(grant.grantId)}/assign`, { body: { targetKind: t.kind, targetId: t.id } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['grants'] }); onDone(); },
  });
  return (
    <>
      <Heading>{tr('Who should get your grant?')}</Heading>
      <Muted>{`${unlocks(grant.unlocks)}. ${tr('Only verified clubs, coaches and players are listed. A grant cannot be changed once given.')}`}</Muted>
      <Field label={tr('Search by name')} value={q} onChangeText={setQ} autoCapitalize="none" />
      <Wrap>
        {[['', 'All'], ['club', 'Clubs'], ['coach', 'Coaches'], ['athlete', 'Players']].map(([k, l]) => <Chip key={k} label={tr(l)} on={kind === k} onPress={() => setKind(k)} />)}
      </Wrap>
      <Problem error={found.error ?? give.error} />
      {found.isLoading ? <Loading /> : null}
      {found.data && !found.data.targets.length ? <Empty>{tr('No verified match. Try another name.')}</Empty> : null}
      {(found.data?.targets ?? []).map(t => (
        <Card key={`${t.kind}${t.id}`} title={t.name ?? ''} detail={[t.orgKind ? tr(t.orgKind) : tr('player'), t.sport, t.city, t.country].filter(Boolean).join(' · ')}>
          {t.bio ? <Muted>{t.bio}</Muted> : null}
          <Button label={tr('GIVE MY GRANT')} busy={give.isPending && give.variables?.id === t.id} onPress={() => give.mutate(t)} />
        </Card>
      ))}
      <Button secondary label={tr('CANCEL')} onPress={onDone} />
    </>
  );
}

export default function AcademyGrants(_: FeatureProps) {
  const [pick, setPick] = useState<Grant>();
  const grants = useQuery({ queryKey: ['grants', 'mine'], queryFn: () => api<{ grants: Grant[] }>('/academy-grants/me/grants') });
  const pats = useQuery({ queryKey: ['grants', 'patronages'], queryFn: () => api<{ patronages: Patronage[] }>('/academy-grants/me/patronages') });
  if (pick) return <Picker grant={pick} onDone={() => setPick(undefined)} />;
  const rows = grants.data?.grants ?? [];
  return (
    <>
      <Muted>{tr('Finish high on the season leaderboard and you win a sponsor grant. You give it to a real youth club, coach or player: it unlocks seats, film-room access or kit for them. Nothing goes to you as cash.')}</Muted>
      <Button secondary label={tr('SEE THE LEADERBOARD')} onPress={() => go('/predict/leaderboard')} />
      <Heading>{tr('My grants')}</Heading>
      {grants.isLoading ? <Loading /> : null}
      <Problem error={grants.error} />
      {grants.data && !rows.length ? <Empty>{tr('You have no grants yet. Climb the season leaderboard to earn one.')}</Empty> : null}
      {rows.map(g => <GrantCard key={g.grantId} g={g} onPick={() => setPick(g)} />)}
      <Heading>{tr('Who I support')}</Heading>
      <Problem error={pats.error} />
      {pats.data && !pats.data.patronages.length ? <Empty>{tr('You are not supporting anyone yet.')}</Empty> : null}
      {(pats.data?.patronages ?? []).map((p, n) => (
        <Card key={n} title={p.target.name ?? ''} detail={[tr(p.badge), p.season, [p.target.sport, p.target.city].filter(Boolean).join(', ')].filter(Boolean).join(' · ')} />
      ))}
    </>
  );
}
