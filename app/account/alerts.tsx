import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { registerForAlerts, openApproval } from '@/alerts/push';
import { apiBase } from '@/api/config';
import { api } from '@/api/http';
import { Button, Card, Heading, Loading, money, Problem, Screen, SignedIn, useLeaveIfDisabled, Empty } from '@/components/ui';

interface Notice { id: string; type: string; title: string; body: string; read?: boolean; data?: { approvalId?: string; url?: string } }
interface Approval { approvalId: string; name: string; amount_minor_units: number; currency: string; requestedBy?: string }

function Alerts() {
  const client = useQueryClient();
  const [on, setOn] = useState<boolean>();
  const [error, setError] = useState<unknown>();
  const notices = useQuery({ queryKey: ['notifications'], queryFn: () => api<{ items: Notice[] }>('/me/notifications'), refetchInterval: 15_000 });
  const approvals = useQuery({ queryKey: ['approvals'], queryFn: () => api<{ items: Approval[] }>('/purchases/approvals'), refetchInterval: 5_000 });
  const deny = useMutation({
    mutationFn: (id: string) => api(`/purchases/approvals/${encodeURIComponent(id)}/deny`, { method: 'POST' }),
    onSettled: () => client.invalidateQueries({ queryKey: ['approvals'] }),
  });
  useLeaveIfDisabled(notices.error);

  useEffect(() => { registerForAlerts(false).then(setOn).catch(() => setOn(false)); }, []);

  const approvalUrl = (id: string) =>
    notices.data?.items.find(n => n.data?.approvalId === id)?.data?.url ?? `${apiBase()}/approve?id=${encodeURIComponent(id)}`;

  return (
    <>
      {on === false ? (
        <Button
          label="TURN ON ALERTS"
          onPress={() => registerForAlerts(true).then(ok => {
            setOn(ok);
            if (!ok) setError(new Error('Alerts are blocked. Allow them for Immerzap in your phone settings.'));
          }).catch(setError)}
        />
      ) : null}
      <Problem error={error ?? notices.error ?? deny.error} />

      {approvals.data?.items.length ? <Heading>Waiting for your approval</Heading> : null}
      {approvals.data?.items.map(a => (
        <Card key={a.approvalId} title={a.name} detail={`${money(a.amount_minor_units, a.currency)} · asked on ${a.requestedBy ?? 'your headset'}`}>
          <Button label="REVIEW IN BROWSER" onPress={() => openApproval(approvalUrl(a.approvalId))} />
          <Button secondary label="DENY" busy={deny.isPending} onPress={() => deny.mutate(a.approvalId)} />
        </Card>
      ))}

      <Heading>Recent</Heading>
      {notices.isLoading ? <Loading /> : null}
      {notices.data && !notices.data.items.length ? <Empty>No alerts yet.</Empty> : null}
      {[...(notices.data?.items ?? [])].reverse().map(n => (
        <Card
          key={n.id} title={n.title} detail={n.body}
          onPress={n.type === 'purchase_approval' ? () => openApproval(n.data?.url) : undefined}
        />
      ))}
    </>
  );
}

export default function AlertsScreen() {
  return (
    <Screen title="Alerts">
      <SignedIn why="Sign in to see your alerts."><Alerts /></SignedIn>
    </Screen>
  );
}
