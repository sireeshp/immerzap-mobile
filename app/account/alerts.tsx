import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { spacing } from '@/theme/tokens';
import { nameOf, switchesOf } from '@/alerts/switches';
import { followNotice, openGameRoom, type NoticeAction, openApproval, registerForAlerts } from '@/alerts/push';
import { apiBase } from '@/api/config';
import { api } from '@/api/http';
import { useChannel } from '@/api/realtime';
import { Button, Card, Chip, Empty, Heading, Loading, money, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { usePages } from '@/social/api';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

interface Notice {
  id: string; type: string; title: string; body: string; read?: boolean; created_at?: string;
  data?: { approvalId?: string; url?: string; roomId?: string }; open?: NoticeAction;
}
interface Approval { approvalId: string; name: string; amount_minor_units: number; currency: string; requestedBy?: string }

function Preferences() {
  const client = useQueryClient();
  const prefs = useQuery({ queryKey: ['notification-preferences'], queryFn: () => api<Record<string, boolean>>('/me/notification-preferences') });
  const save = useMutation({
    mutationFn: (change: Record<string, boolean>) => api('/me/notification-preferences', { body: change }),
    onSettled: () => client.invalidateQueries({ queryKey: ['notification-preferences'] }),
  });
  return (
    <>
      <Heading>{tr('Send me alerts about')}</Heading>
      <Wrap>
        {switchesOf(prefs.data).map(id => (
          <Chip key={id} label={nameOf(id)} on={!!prefs.data?.[id]} disabled={!prefs.data || save.isPending} onPress={() => save.mutate({ [id]: !prefs.data![id] })} />
        ))}
      </Wrap>
      <Muted>{tr('Security alerts, purchase requests and the result of your picks are always sent.')}</Muted>
      <Problem error={prefs.error ?? save.error} />
    </>
  );
}

function AlertsBody() {
  const client = useQueryClient();
  const { user } = useSession();
  useChannel(user ? `notifications:${user.userId}` : undefined, () => { client.invalidateQueries({ queryKey: ['notifications'] }); });
  const [on, setOn] = useState<boolean>();
  const [error, setError] = useState<unknown>();
  const notices = usePages<Notice>(['notifications'], '/me/notifications', 'items', true, 15_000);
  const approvals = useQuery({ queryKey: ['approvals'], queryFn: () => api<{ items: Approval[] }>('/purchases/approvals'), refetchInterval: 5_000 });
  const deny = useMutation({
    mutationFn: (id: string) => api(`/purchases/approvals/${encodeURIComponent(id)}/deny`, { method: 'POST' }),
    onSettled: () => client.invalidateQueries({ queryKey: ['approvals'] }),
  });
  const read = useMutation({
    mutationFn: (id: string) => api(`/me/notifications/${id === 'all' ? 'read-all' : `${encodeURIComponent(id)}/read`}`, { method: 'POST' }),
    onSettled: () => client.invalidateQueries({ queryKey: ['notifications'] }),
  });
  useLeaveIfDisabled(notices.error);

  useEffect(() => { registerForAlerts(false).then(setOn).catch(() => setOn(false)); }, []);

  const approvalUrl = (id: string) =>
    notices.items.find(n => n.data?.approvalId === id)?.data?.url ?? `${apiBase()}/approve?id=${encodeURIComponent(id)}`;
  const unread = (notices.data?.pages[0]?.unreadCount as number | undefined) ?? 0;
  const newest = [...notices.items].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));

  const tap = (n: Notice) => {
    if (!n.read) read.mutate(n.id);
    if (n.type === 'purchase_approval') openApproval(n.data?.url);
    else if (n.type === 'game_invite' && n.data?.roomId) openGameRoom(n.data.roomId);
    else followNotice(n.open);
  };

  return (
    <Screen title={tr('Alerts')} list={{
      data: newest,
      key: n => n.id,
      render: n => <Card icon={n.read ? undefined : 'fiber-manual-record'} title={n.title} detail={n.body} onPress={() => tap(n)} />,
      onEnd: () => { if (notices.hasNextPage && !notices.isFetchingNextPage) notices.fetchNextPage(); },
      empty: notices.data ? <Empty>{tr('No alerts yet.')}</Empty> : null,
      footer: (
        <View style={{ gap: spacing.m }}>
          {notices.hasNextPage ? <Button secondary label={tr('MORE')} busy={notices.isFetchingNextPage} onPress={() => notices.fetchNextPage()} /> : null}
          <Preferences />
        </View>
      ),
    }}>
      {on === false ? (
        <Button
          label={tr('TURN ON ALERTS')}
          onPress={() => registerForAlerts(true).then(ok => {
            setOn(ok);
            if (!ok) setError(new Error(Platform.OS === 'web' ? 'Alerts are blocked. Allow notifications for this site in your browser settings, then try again.' : 'Alerts are blocked. Allow them for Immerzap in your phone settings.'));
          }).catch(setError)}
        />
      ) : null}
      <Problem error={error ?? notices.error ?? deny.error ?? read.error} />

      {approvals.data?.items.length ? <Heading>{tr('Waiting for your approval')}</Heading> : null}
      {approvals.data?.items.map(a => (
        <Card key={a.approvalId} title={a.name} detail={`${money(a.amount_minor_units, a.currency)} · asked on ${a.requestedBy ?? 'your headset'}`}>
          <Button label={tr('REVIEW IN BROWSER')} onPress={() => openApproval(approvalUrl(a.approvalId))} />
          <Button secondary label={tr('DENY')} busy={deny.isPending} onPress={() => deny.mutate(a.approvalId)} />
        </Card>
      ))}

      <Heading>{unread ? `Recent · ${unread} unread` : 'Recent'}</Heading>
      {unread ? <Button secondary label={tr('MARK ALL AS READ')} busy={read.isPending} onPress={() => read.mutate('all')} /> : null}
      {notices.isLoading ? <Loading /> : null}
    </Screen>
  );
}

export default function AlertsScreen() {
  const { signedIn, ready } = useSession();
  if (ready && signedIn) return <AlertsBody />;
  return (
    <Screen title={tr('Alerts')}>
      <SignedIn why={tr('Sign in to see your alerts.')}><></></SignedIn>
    </Screen>
  );
}
