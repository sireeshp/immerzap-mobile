/** Commentators and stars to hire, and the ways into your bookings and channels. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Card, Chip, go, Heading, Loading, money, Problem, requireSignIn, Screen, useLeaveIfDisabled, Wrap, Empty, Windowed } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';

export interface Talent {
  talentId: string; displayName: string; kind: string; bio?: string | null; sports?: string[]; languages: string[];
  ratePerMinute: number; groupRatePerMinute: number; languageRates?: Record<string, number> | null; status: string; rating: number | null; ratings: number;
  availability?: { slotId: string; windows: { start: string; end: string }[] }[];
}

export const KINDS = ['commentator', 'athlete', 'influencer', 'anchor'];
export const talentLine = (t: Talent) =>
  [t.kind, t.languages.join(', '), `${money(t.ratePerMinute)} a minute`, t.rating && `★ ${t.rating} (${t.ratings})`].filter(Boolean).join(' · ');

export default function TalentScreen() {
  const { signedIn } = useSession();
  const [kind, setKind] = useState('');
  const talent = useQuery({ queryKey: ['talent', kind], queryFn: () => api<{ items: Talent[] }>(`/talent${kind ? `?kind=${kind}` : ''}`) });
  const channels = useQuery({
    queryKey: ['athlete-subscriptions'],
    queryFn: () => api<{ items: { athleteId: string; displayName?: string; tierLabel?: string }[] }>('/me/athlete-subscriptions'),
    enabled: signedIn,
  });
  useLeaveIfDisabled(talent.error);
  const mine = (path: string) => () => requireSignIn(signedIn) && go(path);

  return (
    <Screen
      title={tr('Hire talent')}
      list={{
        data: talent.data?.items ?? [],
        key: t => t.talentId,
        render: t => <Card icon="mic" title={t.displayName} detail={talentLine(t)} onPress={() => go(`/talent/${enc(t.talentId)}`)} />,
      }}
    >
      <Card icon="event" title={tr('My bookings')} onPress={mine('/talent/bookings')} />
      <Card icon="record-voice-over" title={tr('Offer your time')} onPress={mine('/talent/offer')} />
      <Card icon="verified" title={tr('Apply as a creator')} onPress={mine('/talent/creator')} />
      {channels.data?.items.length ? <Heading>{tr('My channels')}</Heading> : null}
      {channels.data?.items.length ? (
        <Windowed gap={12} items={channels.data.items} noun="channels" render={c => (
          <Card key={c.athleteId} title={c.displayName ?? 'Channel'} detail={c.tierLabel} onPress={() => go(`/talent/channel/${enc(c.athleteId)}`)} />
        )} />
      ) : null}
      <Heading>{tr('Find someone')}</Heading>
      <Wrap>
        <Chip label={tr('All')} on={!kind} onPress={() => setKind('')} />
        {KINDS.map(k => <Chip key={k} label={k} on={kind === k} onPress={() => setKind(k)} />)}
      </Wrap>
      {talent.isLoading ? <Loading /> : null}
      <Problem error={talent.error} />
      {talent.data && !talent.data.items.length ? <Empty>{tr('No one is available yet.')}</Empty> : null}
    </Screen>
  );
}
