/** Family members on your plan. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type Request } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { Button, Card, Chip, Field, Heading, Loading, Muted, Problem, Screen, SignedIn, Windowed, Wrap } from '@/components/ui';
import { confirm } from '@/shop/api';
import { tr } from '@/i18n/tr';

interface Member { userId?: string; email: string; status: string }

function Members() {
  const [email, setEmail] = useState('');
  const family = useQuery({ queryKey: ['family'], queryFn: () => api<{ members: Member[]; maxMembers: number }>('/me/subscription/family') });
  const act = useMutation({
    mutationFn: ({ path, ...req }: Request & { path: string }) => api(path, req),
    onSuccess: () => { setEmail(''); return family.refetch(); },
  });
  const members = family.data?.members ?? [];
  const full = !!family.data && members.length >= family.data.maxMembers;

  return (
    <>
      {family.isLoading ? <Loading /> : null}
      <Problem error={family.error ?? act.error} />
      {family.data ? <Muted>{`${members.length} of ${family.data.maxMembers} places used. We email each invitation.`}</Muted> : null}
      <Windowed gap={12} items={members} noun="people" render={m => (
        <Card key={m.email} title={m.email} detail={m.status}>
          <Wrap>
            <Chip label={tr('Remove')} disabled={act.isPending} onPress={() => confirm('Remove this person?', m.email, () => act.mutate({ path: `/me/subscription/family/${encodeURIComponent(m.userId ?? m.email)}`, method: 'DELETE' }))} />
          </Wrap>
        </Card>
      )} />
      <Field label={tr('Invite by email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Button label={tr('INVITE')} disabled={full || !email.includes('@') || members.some(m => m.email === email.trim())} busy={act.isPending} onPress={() => act.mutate({ path: '/me/subscription/family/invite', body: { email: email.trim() } })} />
    </>
  );
}

interface Invite { ownerId: string; status: string; invitedAt?: string }

function InviteCard({ invite, onDone }: { invite: Invite; onDone: () => void }) {
  const owner = useQuery({ queryKey: ['profile', invite.ownerId], queryFn: () => api<{ displayName?: string; handle?: string }>(`/users/${encodeURIComponent(invite.ownerId)}`) });
  const answer = useMutation({
    mutationFn: (decision: 'accept' | 'decline') => api(`/me/family-invites/${encodeURIComponent(invite.ownerId)}/${decision}`, { method: 'POST' }),
    onSuccess: async () => { onDone(); await refreshAccount().catch(() => undefined); },
  });
  const joined = invite.status === 'joined';
  return (
    <Card title={`${owner.data?.displayName || owner.data?.handle || 'Someone'}’s plan`} detail={joined ? 'You are on it' : 'Invited you'}>
      <Problem error={answer.error} />
      {joined ? (
        <Button secondary label={tr('LEAVE')} busy={answer.isPending} onPress={() => confirm('Leave this family plan?', 'You lose its benefits.', () => answer.mutate('decline'))} />
      ) : (
        <>
          <Button label={tr('ACCEPT')} busy={answer.isPending} onPress={() => answer.mutate('accept')} />
          <Button secondary label={tr('DECLINE')} busy={answer.isPending} onPress={() => answer.mutate('decline')} />
        </>
      )}
    </Card>
  );
}

function Invites() {
  const invites = useQuery({ queryKey: ['family-invites'], queryFn: () => api<{ items: Invite[] }>('/me/family-invites') });
  return (
    <>
      <Problem error={invites.error} />
      {invites.data?.items.length ? <Heading>{tr('Invitations to you')}</Heading> : null}
      <Windowed gap={12} items={invites.data?.items ?? []} noun="invitations" render={i => <InviteCard key={i.ownerId} invite={i} onDone={invites.refetch} />} />
    </>
  );
}

export default function FamilyScreen() {
  return (
    <Screen title={tr('Family')}>
      <SignedIn why={tr('Sign in to share your plan.')}><Invites /><Members /></SignedIn>
    </Screen>
  );
}
