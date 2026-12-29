import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Button, Card, go, Heading, Loading, money, Muted, Problem, Screen, SignedIn, Windowed } from '@/components/ui';
import { day } from '@/shop/api';
import { tr } from '@/i18n/tr';

interface Wallet { balance_minor_units?: number; ai_credits?: number; currency?: string }
type Row = Record<string, unknown>;

const text = (r: Row) => String(r.description ?? r.reason ?? r.title ?? r.type ?? r.kind ?? 'Activity');
const when = (r: Row) => { const v = r.createdAt ?? r.created_at ?? r.at; return typeof v === 'string' ? day(v) : ''; };
function amount(r: Row, currency: string): string {
  if (typeof r.credits === 'number') return `${r.credits > 0 ? '+' : ''}${r.credits} credits`;
  if (typeof r.delta === 'number') return `${r.delta > 0 ? '+' : ''}${r.delta}`;
  const minor = r.amount_minor_units ?? r.amountMinor;
  return typeof minor === 'number' ? money(minor, String(r.currency ?? currency)) : '';
}

/** What you have left and what it went on. */
function Usage() {
  const wallet = useQuery({ queryKey: ['wallet'], queryFn: () => api<Wallet>('/wallet') });
  const credits = useQuery({ queryKey: ['ai-credits'], queryFn: () => api<{ aiCredits?: number; freeToday?: number; freeDaily?: number }>('/ai/credits'), retry: false });
  const history = useQuery({ queryKey: ['usage-history'], queryFn: async () => { try { return await api<{ items: Row[] }>('/me/usage'); } catch { return api<{ items: Row[] }>('/wallet/transactions'); } } });
  const left = credits.data?.aiCredits ?? wallet.data?.ai_credits ?? 0;
  const currency = wallet.data?.currency ?? 'USD';
  return (
    <>
      {wallet.isLoading || history.isLoading ? <Loading /> : null}
      <Problem error={wallet.error ?? history.error} />
      <Card icon="auto-awesome" title={`${left} ${tr('AI credits')}`}
        detail={credits.data?.freeDaily ? `${tr('Free today')}: ${credits.data.freeToday ?? 0} / ${credits.data.freeDaily}` : null}>
        <Button label={tr('GET MORE CREDITS')} onPress={() => go('/account/plans')} />
      </Card>
      <Heading>{tr('History')}</Heading>
      {history.data && !history.data.items.length ? <Muted>{tr('Nothing yet. Credits you buy and spend will be listed here.')}</Muted> : null}
      <Windowed gap={12} items={history.data?.items ?? []} noun="entries" render={(r, i) => (
        <Card key={String(r.id ?? r.transactionId ?? i)} title={text(r)} detail={[when(r), amount(r, currency)].filter(Boolean).join(' · ') || null} />
      )} />
    </>
  );
}

export default function UsageScreen() {
  return <Screen title={tr('Usage')}><SignedIn why={tr('Sign in to see your usage.')}><Usage /></SignedIn></Screen>;
}
