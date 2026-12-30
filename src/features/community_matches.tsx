/** Your own matches: set up a club, street or school cricket match, share it, and play it with friends. No prizes: it is just for fun. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Chip, Empty, Field, go, Loading, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { enc, useAct, when } from '@/social/api';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Match { matchId: string; title?: string | null; home: string; away: string; status: string; startsAt?: string; league?: string }

const TABS = ['All matches', 'Mine', 'Set up a match'] as const;
type Tab = (typeof TABS)[number];
const OVERS = [5, 10, 20, 50];

function List({ mine, canRemove }: { mine: boolean; canRemove: boolean }) {
  const act = useAct('community');
  const q = useQuery({ queryKey: ['community', 'matches', mine], queryFn: () => api<{ items: Match[] }>(`/community/matches?mine=${mine}`), refetchInterval: 30_000 });
  return (
    <>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {q.data && !q.data.items.length ? <Empty>{mine ? tr('You have not set up a match yet.') : tr('No community matches yet. Be the first to set one up.')}</Empty> : null}
      {(q.data?.items ?? []).map(m => (
        <Card key={m.matchId} title={m.title || `${m.home} v ${m.away}`} detail={`${tr(m.status === 'pre' ? 'Upcoming' : m.status)}${m.startsAt ? ` · ${when(m.startsAt)}` : ''}`} onPress={() => go(`/match/${enc(m.matchId)}`)}>
          {canRemove ? <Button secondary label={tr('DELETE MATCH')} busy={act.isPending} onPress={() => act.mutate(() => api(`/community/matches/${enc(m.matchId)}`, { method: 'DELETE' }))} /> : null}
        </Card>
      ))}
      <Problem error={act.error} />
    </>
  );
}

function Setup({ signedIn }: { signedIn: boolean }) {
  const act = useAct('community');
  const [home, setHome] = useState(''), [away, setAway] = useState(''), [venue, setVenue] = useState(''), [overs, setOvers] = useState(20);
  const make = () => act.mutate(async () => {
    const m = await api<Match>('/community/matches', { body: { home: home.trim(), away: away.trim(), overs, venue: venue.trim() } });
    go(`/match/${enc(m.matchId)}`);
  });
  return (
    <>
      <Muted>{tr('Cricket only for now. You can have 5 unfinished matches. You, and scorers you add, post the score as it happens.')}</Muted>
      <Field label={tr('Home team')} value={home} onChangeText={setHome} maxLength={40} />
      <Field label={tr('Away team')} value={away} onChangeText={setAway} maxLength={40} />
      <Field label={tr('Ground (optional)')} value={venue} onChangeText={setVenue} maxLength={80} />
      <Muted>{tr('Overs per side')}</Muted>
      <Wrap>{OVERS.map(o => <Chip key={o} label={String(o)} on={overs === o} onPress={() => setOvers(o)} />)}</Wrap>
      <Button label={tr('CREATE MATCH')} disabled={home.trim().length < 2 || away.trim().length < 2} busy={act.isPending} onPress={() => { if (requireSignIn(signedIn)) make(); }} />
      <Problem error={act.error} />
    </>
  );
}

export default function CommunityMatches(_: FeatureProps) {
  const { signedIn } = useSession();
  const [tab, setTab] = useState<Tab>('All matches');
  return (
    <>
      <Muted>{tr('Score a club, street or school match and play it with friends: picks, challenges and the wrap-up work just like an official match.')}</Muted>
      <Wrap>{TABS.map(t => <Chip key={t} label={tr(t)} on={tab === t} onPress={() => setTab(t)} />)}</Wrap>
      {tab === 'All matches' ? <List mine={false} canRemove={false} /> : null}
      {tab === 'Mine' ? <List mine canRemove /> : null}
      {tab === 'Set up a match' ? <Setup signedIn={signedIn} /> : null}
    </>
  );
}
