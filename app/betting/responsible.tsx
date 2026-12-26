/** Responsible play for cash betting: limits, reality check, breaks, self-exclusion and the support line. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Linking } from 'react-native';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, Field, go, Heading, Loading, money, Muted, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { useExperience } from '@/play/betMode';
import { tr } from '@/i18n/tr';

interface Responsible {
  dailyDepositMinor: number | null; depositedTodayMinor: number; weeklySpendMinor: number | null; spentThisWeekMinor: number; spentTodayMinor: number;
  realityCheckMinutes: number; pending: Record<string, { value: number | null; effectiveAt: string }>; raiseDelayHours: number;
  breaks: string[]; realityChoices: number[];
}
type Kind = 'dailyDepositMinor' | 'weeklySpendMinor';
const BREAK = (p: string) => (p.endsWith('h') ? `${p.slice(0, -1)} hours` : p.endsWith('d') ? `${p.slice(0, -1)} days` : p);

function Limit({ kind, title, value, used, usedLabel, pending, currency, delay }: {
  kind: Kind; title: string; value: number | null; used: number; usedLabel: string; currency: string;
  pending?: { value: number | null; effectiveAt: string }; delay: number;
}) {
  const client = useQueryClient();
  const [text, setText] = useState('');
  const save = useMutation({
    mutationFn: (valueMinor: number | null) => api<{ applied: boolean; effectiveAt: string | null }>('/betting/responsible/limit', { method: 'PUT', body: { kind, valueMinor } }),
    onSuccess: () => { setText(''); client.invalidateQueries({ queryKey: ['betting', 'responsible'] }); },
  });
  const units = Math.round(Number(text) * 100);
  return (
    <Card title={title} detail={value == null ? 'No limit set' : `${money(value, currency)} · ${usedLabel} ${money(used, currency)}`}>
      {pending ? <Muted>{pending.value == null ? 'Removal' : `Raise to ${money(pending.value, currency)}`} {tr('takes effect')} {new Date(pending.effectiveAt).toLocaleString()}.</Muted> : null}
      <Field label={tr('New limit')} value={text} onChangeText={setText} keyboardType="decimal-pad" />
      <Muted>{tr('Lowering applies straight away. Raising or removing takes effect after')} {delay} {tr('hours.')}</Muted>
      <Button secondary label={tr('SAVE LIMIT')} disabled={!(units > 0)} busy={save.isPending} onPress={() => save.mutate(units)} />
      {value != null ? <Button secondary label={tr('REMOVE LIMIT')} onPress={() => save.mutate(null)} /> : null}
      {save.data ? <Muted>{save.data.applied ? 'Limit applied.' : `Change takes effect ${new Date(save.data.effectiveAt!).toLocaleString()}.`}</Muted> : null}
      <Problem error={save.error} />
    </Card>
  );
}

function Panel() {
  const exp = useExperience();
  const client = useQueryClient();
  const data = useQuery({ queryKey: ['betting', 'responsible'], queryFn: () => api<Responsible>('/betting/responsible') });
  const support = useQuery({ queryKey: ['support-orgs'], queryFn: () => api<{ items: { name: string; url: string; phone?: string | null }[] }>('/compliance/support-orgs') });
  const reality = useMutation({
    mutationFn: (minutes: number) => api('/betting/responsible/reality-check', { method: 'PUT', body: { minutes } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['betting', 'responsible'] }),
  });
  const pause = useMutation({
    mutationFn: (period: string) => api<{ period: string; endsAt: string }>('/betting/responsible/break', { body: { period } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['betting'] }),
  });
  const r = data.data;
  const currency = exp.wallet?.kind === 'cash' ? exp.wallet.currency : 'USD';
  const confirmBreak = (p: string) => Alert.alert(`Take a break for ${BREAK(p)}?`, 'Betting and deposits are paused for that time. You cannot end it early.', [
    { text: 'Cancel', style: 'cancel' }, { text: 'Start break', style: 'destructive', onPress: () => pause.mutate(p) },
  ]);
  return (
    <>
      {data.isLoading ? <Loading /> : null}
      <Problem error={data.error ?? reality.error ?? pause.error} />
      {exp.wallet?.kind === 'cash' ? <Card icon="account-balance-wallet" title={exp.labels.walletTitle} detail={money(exp.wallet.balanceMinorUnits, exp.wallet.currency)} /> : null}
      {r ? (
        <>
          <Heading>{tr('Limits')}</Heading>
          <Limit kind="dailyDepositMinor" title={tr('Daily deposit limit')} value={r.dailyDepositMinor} used={r.depositedTodayMinor} usedLabel="deposited today" pending={r.pending.dailyDepositMinor} currency={currency} delay={r.raiseDelayHours} />
          <Limit kind="weeklySpendMinor" title={tr('Weekly spend limit')} value={r.weeklySpendMinor} used={r.spentThisWeekMinor} usedLabel="spent this week" pending={r.pending.weeklySpendMinor} currency={currency} delay={r.raiseDelayHours} />
          <Heading>{tr('Reality check')}</Heading>
          <Muted>{`Every ${r.realityCheckMinutes} minutes while you play`}</Muted>
          <Wrap>{r.realityChoices.map(m => <Chip key={m} label={`${m} min`} on={m === r.realityCheckMinutes} onPress={() => reality.mutate(m)} />)}</Wrap>
          <Heading>{tr('Take a break')}</Heading>
          <Muted>{tr('Pauses betting and deposits for the time you choose.')}</Muted>
          <Wrap>{r.breaks.map(p => <Chip key={p} label={BREAK(p)} onPress={() => confirmBreak(p)} />)}</Wrap>
          {pause.data ? <Body>{tr('Break until')} {new Date(pause.data.endsAt).toLocaleString()}.</Body> : null}
          <Heading>{tr('Self-exclude')}</Heading>
          <Muted>{tr('Block betting for 6 months or longer. You will be asked to confirm before it starts.')}</Muted>
          <Button secondary label={tr('SELF-EXCLUDE')} onPress={() => go('/wellbeing')} />
        </>
      ) : null}
      <Heading>{tr('Support line, 24 hours')}</Heading>
      {support.data?.items.map(o => (
        <Card key={o.name} icon="support-agent" title={o.name} detail={o.phone} onPress={() => Linking.openURL(o.url).catch(() => undefined)} />
      ))}
    </>
  );
}

export default function ResponsibleScreen() {
  return <Screen title={tr('Responsible play')}><SignedIn why={tr('Sign in to manage your limits.')}><Panel /></SignedIn></Screen>;
}
