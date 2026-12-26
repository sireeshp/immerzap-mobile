/** Calls and shout-outs you booked, or that fans booked with you. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Card, Chip, Loading, money, Muted, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct, when } from '@/social/api';
import { LiveCall, type Call } from '@/social/LiveCall';
import { tr } from '@/i18n/tr';

interface Booking {
  bookingId: string; talentId: string; fanId: string; start: string; minutes: number; kind: 'call' | 'shoutout';
  message?: string | null; priceMinorUnits: number; status: string; rating?: number | null;
}

export default function BookingsScreen() {
  const { user, signedIn } = useSession();
  const [call, setCall] = useState<Call | null>(null);
  const list = useQuery({ queryKey: ['bookings'], queryFn: () => api<{ items: Booking[] }>('/me/bookings'), enabled: signedIn });
  const act = useAct('bookings');
  const decide = (id: string, decision: string) => act.mutate(() => api(`/bookings/${enc(id)}/${decision}`, { method: 'POST' }));

  return (
    <Screen
      title={tr('My bookings')}
      list={{
        data: signedIn ? list.data?.items ?? [] : [],
        key: b => b.bookingId,
        render: b => {
        const talent = b.talentId === user?.userId;
        const open = b.status === 'requested' || b.status === 'accepted';
        return (
          <Card
            title={`${b.kind === 'call' ? `${b.minutes} min call` : 'Shout-out'} · ${talent ? 'for a fan' : 'booked by you'}`}
            detail={[when(b.start), money(b.priceMinorUnits), b.status.replace('_', ' '), b.message].filter(Boolean).join(' · ')}
          >
            <Wrap>
              {talent && b.status === 'requested' ? (
                <>
                  <Chip label={tr('Accept')} onPress={() => decide(b.bookingId, 'accept')} />
                  <Chip label={tr('Decline')} onPress={() => decide(b.bookingId, 'decline')} />
                </>
              ) : null}
              {b.status === 'accepted' && b.kind === 'call' ? (
                <>
                  <Chip label={tr('Join call')} onPress={() => act.mutate(async () => {
                    const r = await api<{ livekitToken: string; url: string }>(`/bookings/${enc(b.bookingId)}/join`, { method: 'POST' });
                    setCall({ url: r.url, token: r.livekitToken });
                  })} />
                  <Chip label={tr('Mark finished')} onPress={() => decide(b.bookingId, 'complete')} />
                </>
              ) : null}
              {talent && b.status === 'accepted' && b.kind === 'shoutout' ? <Chip label={tr('Read on air')} onPress={() => decide(b.bookingId, 'complete')} /> : null}
              {open ? <Chip label={tr('Cancel booking')} onPress={() => decide(b.bookingId, 'cancel')} /> : null}
            </Wrap>
            {!talent && open && b.kind === 'call' ? <Muted>{tr('Cancelling within 24 hours of an accepted call refunds half.')}</Muted> : null}
            {!talent && b.status === 'completed' ? (
              b.rating ? <Muted>{tr('You rated this')} {'★'.repeat(b.rating)}</Muted> : (
                <Wrap>
                  {[1, 2, 3, 4, 5].map(stars => (
                    <Chip key={stars} label={`${stars} ★`}
                      onPress={() => act.mutate(() => api(`/me/bookings/${enc(b.bookingId)}/rating`, { body: { stars } }))} />
                  ))}
                </Wrap>
              )
            ) : null}
          </Card>
        );
        },
      }}
    >
      <SignedIn why={tr('Sign in to see your bookings.')}>
        {list.isLoading ? <Loading /> : null}
        <Problem error={list.error ?? act.error} />
        {list.data && !list.data.items.length ? <Muted>{tr('No bookings yet.')}</Muted> : null}
        <LiveCall call={call} onClose={() => setCall(null)} />
      </SignedIn>
    </Screen>
  );
}
