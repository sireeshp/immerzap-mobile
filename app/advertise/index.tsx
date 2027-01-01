/** Self-serve advertising: apply, build a campaign, submit it for review, pause or end it, top up the balance, and see results. Every ad is reviewed before it shows. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Field, Heading, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { openPayment } from '@/shop/api';
import { BonusCodes, Selling } from '@/advertise/more';
import { AudiencePick, CustomerLists, Integration, Offers, RatePicker, Reasons, type Pricing, type Risk } from '@/advertise/parts';
import { colors, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Account { status: 'pending' | 'approved' | 'blocked'; business_name?: string; note?: string; risk?: Risk | null; billing?: string; responsibility?: string }
interface Me { account: Account | null; responsibility?: string }
interface Campaign {
  id: string; name: string; type?: string; title?: string; cta_url?: string; cta_label?: string; image_url?: string; category?: string; countries?: string[];
  status: 'draft' | 'pending' | 'live' | 'paused' | 'rejected' | 'ended'; reject_reason?: string; responsibility?: string; risk?: Risk | null;
  pricing?: Pricing; slots?: string[]; audience?: { suppressListIds?: string[]; signedInOnly?: boolean };
}
interface Billing { mode?: string; balanceMinor?: number; spentMinor?: number; minTopUpMinor?: number; maxTopUpMinor?: number; paused?: boolean; currency?: string }
interface Results { currency?: string; impressions?: number; clicks?: number; owedMinorUnits?: number; billing?: string }

/** The server's notice, word for word. Nothing is shown until it sends one. */
const Notice = ({ text }: { text?: string }) => (text ? <Text style={s.notice}>{text}</Text> : null);
const money = (minor: number | undefined, cur?: string) => `${((minor ?? 0) / 100).toFixed(2)}${cur ? ` ${cur}` : ''}`;

function Apply({ notice, onDone }: { notice?: string; onDone: () => void }) {
  const [f, setF] = useState({ business: '', website: '', email: '', category: '' });
  const apply = useMutation({ mutationFn: () => api('/advertisers/apply', { body: f }), onSuccess: onDone });
  const ok = f.business.trim() && f.website.trim() && f.email.trim();
  return (
    <View style={{ gap: spacing.m }}>
      <Muted>{tr('Show your ad to fans inside the app. We review every ad before it goes live.')}</Muted>
      <Field label={tr('Business name')} value={f.business} onChangeText={v => setF({ ...f, business: v })} />
      <Field label={tr('Website')} value={f.website} onChangeText={v => setF({ ...f, website: v })} autoCapitalize="none" keyboardType="url" />
      <Field label={tr('Contact email')} value={f.email} onChangeText={v => setF({ ...f, email: v })} autoCapitalize="none" keyboardType="email-address" />
      <Field label={tr('Category')} value={f.category} onChangeText={v => setF({ ...f, category: v })} />
      <Notice text={notice} />
      <Problem error={apply.error} />
      <Button label={tr('APPLY')} disabled={!ok} busy={apply.isPending} onPress={() => apply.mutate()} />
    </View>
  );
}

function Editor({ c, notice, onDone }: { c?: Campaign; notice?: string; onDone: () => void }) {
  const [f, setF] = useState({ name: c?.name ?? '', title: c?.title ?? '', cta_url: c?.cta_url ?? '', cta_label: c?.cta_label ?? 'Learn more', image_url: c?.image_url ?? '', countries: (c?.countries ?? []).join(',') });
  const [pricing, setPricing] = useState<Pricing>(c?.pricing ?? 'cpm');
  const [slots, setSlots] = useState<string[]>(c?.slots ?? []);
  const [ids, setIds] = useState<string[]>(c?.audience?.suppressListIds ?? []);
  const [signed, setSigned] = useState(!!c?.audience?.signedInOnly);
  const save = useMutation({
    mutationFn: async () => {
      const body = { ...f, type: 'banner', pricing, slots, audience: { suppressListIds: ids, signedInOnly: signed }, countries: f.countries.split(',').map(x => x.trim().toUpperCase()).filter(Boolean) };
      return c ? api<Campaign>(`/advertisers/campaigns/${c.id}`, { method: 'PUT', body }) : api<Campaign>('/advertisers/campaigns', { body });
    },
    onSuccess: onDone,
  });
  return (
    <View style={s.box}>
      <Field label={tr('Campaign name')} value={f.name} onChangeText={v => setF({ ...f, name: v })} />
      <Field label={tr('Headline')} value={f.title} onChangeText={v => setF({ ...f, title: v })} maxLength={80} />
      <Field label={tr('Link')} value={f.cta_url} onChangeText={v => setF({ ...f, cta_url: v })} autoCapitalize="none" keyboardType="url" />
      <Field label={tr('Button text')} value={f.cta_label} onChangeText={v => setF({ ...f, cta_label: v })} maxLength={24} />
      <Field label={tr('Image link')} value={f.image_url} onChangeText={v => setF({ ...f, image_url: v })} autoCapitalize="none" keyboardType="url" />
      <Field label={tr('Countries (codes, comma separated; empty for all)')} value={f.countries} onChangeText={v => setF({ ...f, countries: v })} autoCapitalize="characters" />
      <RatePicker country={f.countries.split(',')[0]?.trim().toUpperCase() || undefined} pricing={pricing} slots={slots} onPricing={setPricing} onSlots={setSlots} />
      <AudiencePick ids={ids} signedOnly={signed} onIds={setIds} onSigned={setSigned} />
      <Notice text={notice} />
      <Problem error={save.error} />
      <Button label={c ? tr('SAVE CHANGES') : tr('CREATE CAMPAIGN')} busy={save.isPending} disabled={!f.title.trim() || !f.cta_url.trim()} onPress={() => save.mutate()} />
    </View>
  );
}

function Row({ c, notice, reload }: { c: Campaign; notice?: string; reload: () => void }) {
  const [edit, setEdit] = useState(false);
  const act = useMutation({ mutationFn: (a: string) => api(`/advertisers/campaigns/${c.id}/${a}`, { method: 'POST' }), onSuccess: reload });
  const editable = c.status === 'draft' || c.status === 'rejected';
  return (
    <Card title={`${c.name} · ${tr(c.status.toUpperCase())}`} detail={[c.title, c.status === 'rejected' && c.reject_reason ? `${tr('Not approved')}: ${c.reject_reason}` : ''].filter(Boolean).join(' · ')}>
      <Problem error={act.error} />
      <Reasons risk={c.risk} show={c.status === 'rejected' || c.status === 'pending'} />
      {c.status === 'pending' ? <Muted>{tr('Our team will look at this one.')}</Muted> : null}
      {editable ? <Button secondary label={edit ? tr('CLOSE') : tr('EDIT')} onPress={() => setEdit(!edit)} /> : null}
      {edit ? <Editor c={c} notice={notice} onDone={() => { setEdit(false); reload(); }} /> : null}
      {editable ? <><Notice text={c.responsibility ?? notice} /><Button label={tr('SUBMIT FOR REVIEW')} busy={act.isPending && act.variables === 'submit'} onPress={() => act.mutate('submit')} /></> : null}
      {c.status === 'live' ? <Button secondary label={tr('PAUSE')} onPress={() => act.mutate('pause')} /> : null}
      {c.status === 'paused' ? <Button label={tr('RESUME')} onPress={() => act.mutate('resume')} /> : null}
      {c.status === 'live' || c.status === 'paused' ? <Button secondary label={tr('END')} onPress={() => act.mutate('end')} /> : null}
    </Card>
  );
}

function Body() {
  const client = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [amount, setAmount] = useState('');
  const me = useQuery({ queryKey: ['advertiser', 'me'], retry: false, queryFn: () => api<Me>('/advertisers/me') });
  const approved = me.data?.account?.status === 'approved';
  const camps = useQuery({ queryKey: ['advertiser', 'campaigns'], enabled: approved, retry: false, queryFn: () => api<{ items: Campaign[] }>('/advertisers/campaigns') });
  const bill = useQuery({ queryKey: ['advertiser', 'billing'], enabled: approved, retry: false, queryFn: () => api<Billing>('/advertisers/billing') });
  const res = useQuery({ queryKey: ['advertiser', 'results'], enabled: approved, retry: false, queryFn: () => api<Results>('/advertisers/results') });
  const reload = () => client.invalidateQueries({ queryKey: ['advertiser'] });
  const top = useMutation({
    mutationFn: async () => { const r = await api<{ checkoutUrl?: string }>('/advertisers/billing/topup', { body: { amountMinor: Math.round(parseFloat(amount) * 100) } }); await openPayment(r.checkoutUrl); },
  });
  const notice = me.data?.responsibility;
  const a = me.data?.account;
  if (me.isLoading) return <Loading />;
  if (!a) return <><Problem error={me.error} /><Apply notice={notice} onDone={reload} /></>;
  if (a.status !== 'approved') {
    return <><Heading>{a.business_name ?? tr('Advertiser')}</Heading><Muted>{a.status === 'pending' ? tr('Your application is being reviewed. We will let you know.') : tr('This advertiser account is closed.')}</Muted>{a.note ? <Muted>{a.note}</Muted> : null}<Reasons risk={a.risk} show /></>;
  }
  const b = bill.data;
  return (
    <View style={{ gap: spacing.l }}>
      <Heading>{a.business_name ?? tr('Advertiser')}</Heading>
      {b && b.mode === 'prepaid' ? (
        <View style={s.box}>
          <Text style={s.big}>{money(b.balanceMinor, b.currency)}</Text>
          <Muted>{`${tr('Balance')} · ${tr('Spent')} ${money(b.spentMinor, b.currency)}${b.paused ? ` · ${tr('Paused: add funds to resume')}` : ''}`}</Muted>
          <Field label={tr('Top up amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          <Problem error={top.error} />
          <Button label={tr('ADD FUNDS')} busy={top.isPending} disabled={!(parseFloat(amount) > 0)} onPress={() => top.mutate()} />
        </View>
      ) : null}
      {res.data ? <Muted>{`${(res.data.impressions ?? 0).toLocaleString()} ${tr('views')} · ${(res.data.clicks ?? 0).toLocaleString()} ${tr('clicks')}${res.data.billing ? ` · ${res.data.billing}` : ''}`}</Muted> : null}
      <Heading>{tr('Campaigns')}</Heading>
      <Problem error={camps.error} />
      {(camps.data?.items ?? []).map(c => <Row key={c.id} c={c} notice={notice} reload={reload} />)}
      {(camps.data?.items ?? []).length === 0 && !camps.isLoading ? <Muted>{tr('No campaigns yet.')}</Muted> : null}
      {adding ? <Editor notice={notice} onDone={() => { setAdding(false); reload(); }} /> : <Button secondary label={tr('NEW CAMPAIGN')} onPress={() => setAdding(true)} />}
      <CustomerLists />
      <Offers />
      <BonusCodes />
      <Selling currency={bill.data?.currency} />
      <Integration />
    </View>
  );
}

export default function Advertise() {
  return (
    <Screen title={tr('Advertise')}>
      <SignedIn why={tr('Sign in to advertise.')}><Body /></SignedIn>
    </Screen>
  );
}

const s = StyleSheet.create({
  notice: { color: colors.textMuted, fontSize: sizes.s, fontStyle: 'italic' },
  box: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: spacing.m, gap: spacing.s },
  big: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
});
