/** Family members on your plan. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type Request } from '@/api/http';
import { Button, Card, Chip, Field, Loading, Muted, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { confirm } from '@/shop/api';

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
      {family.data ? <Muted>{`${members.length} of ${family.data.maxMembers} places used. No email is sent yet, so tell them yourself.`}</Muted> : null}
      {members.map(m => (
        <Card key={m.email} title={m.email} detail={m.status}>
          <Wrap>
            <Chip label="Remove" disabled={act.isPending} onPress={() => confirm('Remove this person?', m.email, () => act.mutate({ path: `/me/subscription/family/${encodeURIComponent(m.userId ?? m.email)}`, method: 'DELETE' }))} />
          </Wrap>
        </Card>
      ))}
      <Field label="Invite by email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Button label="INVITE" disabled={full || !email.includes('@') || members.some(m => m.email === email.trim())} busy={act.isPending} onPress={() => act.mutate({ path: '/me/subscription/family/invite', body: { email: email.trim() } })} />
    </>
  );
}

export default function FamilyScreen() {
  return (
    <Screen title="Family">
      <SignedIn why="Sign in to share your plan."><Members /></SignedIn>
    </Screen>
  );
}
