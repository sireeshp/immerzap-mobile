import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Empty, Heading, Loading, Muted, Problem, requireSignIn, Screen } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Tournament { id: string; title: string; description?: string; sport?: string; league?: string; status?: string; startsAt?: string; endsAt?: string; entrants?: number; alive?: number; joined?: boolean; canJoin?: boolean; yourStatus?: string; currentMatchday?: number }
interface Available { canPick?: boolean; yourPick?: unknown; items?: { matchId: string; title?: string; locked?: boolean; calledOff?: boolean; teams: { side: 'home' | 'away'; teamId?: string; name: string; available: boolean; unavailableReason?: 'locked' | 'used' | null; selected?: boolean }[] }[] }

function Picks({ id }: { id: string }) {
  const client = useQueryClient();
  const av = useQuery({ queryKey: ['survivor', id, 'picks'], retry: false, queryFn: () => api<Available>(`/survivor/${encodeURIComponent(id)}/picks/available`) });
  const pick = useMutation({
    mutationFn: (v: { matchId: string; side: string }) => api(`/survivor/${encodeURIComponent(id)}/picks`, { method: 'PUT', body: v }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['survivor', id] }),
  });
  if (av.isLoading) return <Loading />;
  const matches = av.data?.items ?? [];
  return (
    <View style={{ gap: spacing.s }}>
      <Problem error={av.error ?? pick.error} />
      {!matches.length && av.data ? <Muted>{tr('No matches to pick from yet.')}</Muted> : null}
      {matches.map(m => (
        <View key={m.matchId} style={{ gap: spacing.xs }}>
          {m.title ? <Text style={{ color: colors.text, fontSize: sizes.s, fontWeight: '700' }}>{m.title}</Text> : null}
          {m.teams.map(t => (
            <Button key={t.side} secondary={!t.selected} disabled={!t.available && !t.selected} busy={pick.isPending}
              label={`${t.name}${t.selected ? ` · ${tr('your pick')}` : t.unavailableReason === 'used' ? ` · ${tr('already used')}` : t.unavailableReason === 'locked' ? ` · ${tr('locked')}` : ''}`}
              onPress={() => pick.mutate({ matchId: m.matchId, side: t.side })} />
          ))}
        </View>
      ))}
    </View>
  );
}

function One({ t }: { t: Tournament }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const join = useMutation({
    mutationFn: () => api(`/survivor/${encodeURIComponent(t.id)}/join`, { method: 'POST' }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['survivor'] }); setOpen(true); },
  });
  return (
    <Card title={t.title} detail={[t.status, t.league ?? t.sport, t.entrants != null ? `${t.entrants} ${tr('players')}` : ''].filter(Boolean).join(' · ')}>
      {t.description ? <Muted>{t.description}</Muted> : null}
      <Problem error={join.error} />
      {t.joined || t.canJoin === false ? (t.joined ? <Button secondary label={open ? tr('HIDE PICKS') : tr('MAKE YOUR PICK')} onPress={() => setOpen(o => !o)} /> : null) : <Button label={tr('JOIN FREE')} busy={join.isPending} onPress={() => { if (requireSignIn(signedIn)) join.mutate(); }} />}
      {open && t.joined ? <Picks id={t.id} /> : null}
    </Card>
  );
}

/** Last Fan Standing: one team a matchday, a wrong pick and you are out. */
export default function Survivor() {
  const q = useQuery({ queryKey: ['survivor'], retry: false, queryFn: () => api<{ items: Tournament[] }>('/survivor') });
  return (
    <Screen title={tr('Last Fan Standing')}>
      <Muted>{tr('Each matchday pick one team. A wrong pick puts you out, and a team can be used only once. Free to enter. Points have no cash value.')}</Muted>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {q.data && !q.data.items.length ? <Empty>{tr('No tournament is running right now. The next one will show here.')}</Empty> : null}
      {(q.data?.items ?? []).length ? <Heading>{tr('Tournaments')}</Heading> : null}
      {(q.data?.items ?? []).map(t => <One key={t.id} t={t} />)}
    </Screen>
  );
}
