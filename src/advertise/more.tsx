/** Advertiser tools, part 2: bonus Points codes and selling goods in the app. Each section hides itself when the server says it is off. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Chip, Field, Heading, Muted, Problem } from '@/components/ui';
import { Reasons, type Risk } from '@/advertise/parts';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

const money = (m: number, cur?: string) => `${(m / 100).toFixed(2)}${cur ? ` ${cur}` : ''}`;
const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

interface Terms { offered?: boolean; feeMinor?: number; currency?: string; maxPointsPerCode?: number; maxOutstandingCodes?: number; maxPerBatch?: number; notice?: string }
interface Code { code: string; points: number; status: string; expiresAt?: string | null; usedAt?: string | null }
interface Minted { codes: string[]; points: number; expiresAt?: string | null }
const STATUS = ['', 'available', 'used', 'void'];

export function BonusCodes() {
  const client = useQueryClient();
  const [f, setF] = useState({ count: '10', points: '100', validDays: '30' });
  const [status, setStatus] = useState('');
  const [made, setMade] = useState<Minted | null>(null);
  const [copied, setCopied] = useState('');
  const terms = useQuery({ queryKey: ['advertiser', 'bonus-terms'], retry: false, queryFn: () => api<Terms>('/advertisers/bonus-codes/terms') });
  const on = terms.data?.offered === true;
  const list = useQuery({ queryKey: ['advertiser', 'bonus-codes', status], enabled: on, retry: false, queryFn: () => api<{ counts?: Record<string, number>; items: Code[] }>(`/advertisers/bonus-codes${status ? `?status=${status}` : ''}`) });
  const mint = useMutation({
    mutationFn: () => api<Minted>('/advertisers/bonus-codes', { body: { count: parseInt(f.count, 10) || 1, points: parseInt(f.points, 10) || 0, validDays: parseInt(f.validDays, 10) || 0 } }),
    onSuccess: r => { setMade(r); client.invalidateQueries({ queryKey: ['advertiser', 'bonus-codes'] }); },
  });
  const void_ = useMutation({ mutationFn: (c: string) => api(`/advertisers/bonus-codes/${encodeURIComponent(c)}`, { method: 'DELETE' }), onSuccess: () => client.invalidateQueries({ queryKey: ['advertiser', 'bonus-codes'] }) });
  if (!on) return null;
  const t = terms.data!;
  const copy = async (k: string, v: string) => { await Clipboard.setStringAsync(v); setCopied(k); setTimeout(() => setCopied(''), 2000); };
  const csv = (codes: Code[] | string[], pts?: number, exp?: string | null) => ['code,points,expires', ...(codes as (Code | string)[]).map(c => (typeof c === 'string' ? `${c},${pts ?? ''},${day(exp)}` : `${c.code},${c.points},${day(c.expiresAt)}`))].join('\n');
  return (
    <View style={{ gap: spacing.m }}>
      <Heading>{tr('Bonus Points codes')}</Heading>
      {t.notice ? <Muted>{t.notice}</Muted> : null}
      <Muted>{`${tr('Fee per used code')}: ${money(t.feeMinor ?? 0, t.currency)} · ${tr('Points have no cash value.')}${t.maxPointsPerCode ? ` ${tr('Up to')} ${t.maxPointsPerCode.toLocaleString()} ${tr('Points per code.')}` : ''}`}</Muted>
      <View style={s.box}>
        <Field label={tr(`How many codes${t.maxPerBatch ? ` (up to ${t.maxPerBatch})` : ''}`)} value={f.count} onChangeText={v => setF({ ...f, count: v })} keyboardType="number-pad" />
        <Field label={tr('Play Points in each code')} value={f.points} onChangeText={v => setF({ ...f, points: v })} keyboardType="number-pad" />
        <Field label={tr('Valid for how many days (0 = no end)')} value={f.validDays} onChangeText={v => setF({ ...f, validDays: v })} keyboardType="number-pad" />
        <Problem error={mint.error} />
        <Button label={tr('MAKE CODES')} busy={mint.isPending} disabled={!(parseInt(f.count, 10) > 0) || !(parseInt(f.points, 10) > 0)} onPress={() => mint.mutate()} />
      </View>
      {made ? (
        <View style={s.box}>
          <Text style={s.strong}>{`${made.codes.length.toLocaleString()} ${tr('new codes')}`}</Text>
          <Text style={[s.small, { color: colors.warning }]}>{tr('Copy them now. They are shown only once.')}</Text>
          <Text style={s.mono} selectable>{made.codes.slice(0, 12).join('\n')}{made.codes.length > 12 ? `\n… +${made.codes.length - 12}` : ''}</Text>
          <Button secondary label={copied === 'c' ? `\u2713 ${tr('COPIED')}` : tr('COPY ALL CODES')} onPress={() => copy('c', made.codes.join('\n'))} />
          <Button secondary label={copied === 'v' ? `\u2713 ${tr('COPIED')}` : tr('COPY AS CSV')} onPress={() => copy('v', csv(made.codes, made.points, made.expiresAt))} />
        </View>
      ) : null}
      {list.data?.counts ? <Muted>{Object.entries(list.data.counts).map(([k, v]) => `${v.toLocaleString()} ${tr(k)}`).join(' · ')}</Muted> : null}
      <View style={s.wrap}>{STATUS.map(x => <Chip key={x} label={x ? tr(x) : tr('All')} on={status === x} onPress={() => setStatus(x)} />)}</View>
      <Problem error={void_.error} />
      {(list.data?.items ?? []).slice(0, 30).map(c => (
        <Card key={c.code} title={c.code} detail={`${c.points.toLocaleString()} ${tr('Points')} · ${tr(c.status)}${c.expiresAt ? ` · ${tr('ends')} ${day(c.expiresAt)}` : ''}${c.usedAt ? ` · ${tr('used')} ${day(c.usedAt)}` : ''}`}>
          {c.status === 'available' ? <Button secondary label={tr('CANCEL THIS CODE')} onPress={() => void_.mutate(c.code)} /> : null}
        </Card>
      ))}
      {(list.data?.items ?? []).length ? <Button secondary label={copied === 'l' ? `\u2713 ${tr('COPIED')}` : tr('COPY THIS LIST AS CSV')} onPress={() => copy('l', csv(list.data!.items))} /> : null}
    </View>
  );
}

interface Payout { connected?: boolean; chargesEnabled?: boolean; payoutsEnabled?: boolean; needsOnboarding?: boolean; onboardingUrl?: string }
interface Product { productId: string; title: string; description?: string; kind: string; priceMinor: number; currency?: string; imageUrl?: string; countries?: string[]; stock?: number | null; sold?: number; status?: string; active?: boolean; rejectReason?: string | null; risk?: Risk | null; returnsPolicy?: string; supportEmail?: string; shippingNote?: string }
interface Order { orderId: string; title: string; amountMinor: number; currency?: string; status: string; at?: string; trackingUrl?: string | null; shipTo?: Record<string, string> | string | null; notice?: string }

/** Selling goods and services in the app. Hidden when the server answers that the marketplace is off. */
export function Selling({ currency }: { currency?: string }) {
  const client = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ title: '', description: '', price: '', imageUrl: '', countries: (() => { try { return (Intl.DateTimeFormat().resolvedOptions().locale.split('-')[1] ?? '').toUpperCase(); } catch { return ''; } })(), stock: '', returnsPolicy: '', supportEmail: '', shippingNote: '' });
  const [kind, setKind] = useState<'physical' | 'service'>('physical');
  const [track, setTrack] = useState<Record<string, string>>({});
  const products = useQuery({ queryKey: ['advertiser', 'products'], retry: false, queryFn: () => api<{ items: Product[] }>('/advertisers/products') });
  const orders = useQuery({ queryKey: ['advertiser', 'orders'], enabled: products.isSuccess, retry: false, queryFn: () => api<{ items: Order[] }>('/advertisers/orders') });
  const pay = useMutation({
    mutationFn: async () => { const r = await api<Payout>('/advertisers/payouts', { body: { returnUrl: typeof window !== 'undefined' && window.location ? window.location.href : 'https://app.immerzap.com/advertise', refresh: true } }); if (r.onboardingUrl) await WebBrowser.openBrowserAsync(r.onboardingUrl).catch(() => Linking.openURL(r.onboardingUrl!)); return r; },
  });
  const status = useQuery({ queryKey: ['advertiser', 'payout'], enabled: products.isSuccess, retry: false, queryFn: () => api<Payout>('/advertisers/payouts') });
  const reload = () => client.invalidateQueries({ queryKey: ['advertiser'] });
  const save = useMutation({
    mutationFn: () => api('/advertisers/products', { body: { title: f.title, description: f.description, kind, priceMinor: Math.round(parseFloat(f.price) * 100), imageUrl: f.imageUrl, countries: f.countries.split(',').map(x => x.trim().toUpperCase()).filter(Boolean), stock: f.stock.trim() ? parseInt(f.stock, 10) : null, returnsPolicy: f.returnsPolicy, supportEmail: f.supportEmail, shippingNote: f.shippingNote } }),
    onSuccess: () => { setAdding(false); reload(); },
  });
  const pause = useMutation({ mutationFn: (p: Product) => api(`/advertisers/products/${p.productId}`, { method: 'PUT', body: { active: !p.active } }), onSuccess: reload });
  const ship = useMutation({ mutationFn: (o: Order) => api(`/advertisers/orders/${o.orderId}/ship`, { body: { trackingUrl: track[o.orderId] ?? '' } }), onSuccess: reload });
  const refund = useMutation({ mutationFn: (o: Order) => api(`/advertisers/orders/${o.orderId}/refund`, { method: 'POST' }), onSuccess: reload });
  // A 404 (or any refusal) means selling is not switched on: show nothing.
  if (!products.isSuccess) return null;
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  // The read-only GET never creates anything; only the setup button (POST) does. Until the GET exists the button stays.
  const p0: Payout = pay.data ?? status.data ?? { needsOnboarding: true };
  return (
    <View style={{ gap: spacing.m }}>
      <Heading>{tr('Sell in the app')}</Heading>
      <Muted>{tr('Sell physical goods and services to fans. You are the seller and you ship and support the order; Immerzap promotes it. Digital items cannot be sold here.')}</Muted>
      {p0.needsOnboarding !== false ? (
        <View style={s.box}>
          <Text style={s.strong}>{tr('Get paid')}</Text>
          <Muted>{tr('Payouts go to your own account with our payment partner. Your bank and ID details stay with them.')}</Muted>
          <Problem error={pay.error} />
          <Button label={p0.connected ? tr('FINISH PAYOUT SETUP') : tr('SET UP PAYOUTS')} busy={pay.isPending} onPress={() => pay.mutate()} />
        </View>
      ) : <Muted>{tr('Payouts are set up.')}</Muted>}
      {(products.data?.items ?? []).map(p => (
        <Card key={p.productId} title={`${p.title} · ${tr((p.status ?? 'pending').toUpperCase())}`} detail={`${money(p.priceMinor, p.currency ?? currency)} · ${p.sold ?? 0} ${tr('sold')}${p.stock != null ? ` · ${p.stock} ${tr('left')}` : ''}`} image={p.imageUrl || undefined}>
          {p.rejectReason ? <Muted>{`${tr('Not approved')}: ${p.rejectReason}`}</Muted> : null}
          <Reasons risk={p.risk} show={p.status !== 'approved'} />
          {p.status === 'approved' ? <Button secondary label={p.active ? tr('PAUSE') : tr('RESUME')} busy={pause.isPending} onPress={() => pause.mutate(p)} /> : null}
        </Card>
      ))}
      {adding ? (
        <View style={s.box}>
          <View style={s.wrap}><Chip label={tr('Physical goods')} on={kind === 'physical'} onPress={() => setKind('physical')} /><Chip label={tr('Service')} on={kind === 'service'} onPress={() => setKind('service')} /></View>
          <Field label={tr('Title')} value={f.title} onChangeText={set('title')} maxLength={120} />
          <Field label={tr('Description')} value={f.description} onChangeText={set('description')} multiline maxLength={1000} />
          <Field label={tr(`Price${currency ? ` (${currency})` : ''}`)} value={f.price} onChangeText={set('price')} keyboardType="decimal-pad" />
          <Field label={tr('Image link')} value={f.imageUrl} onChangeText={set('imageUrl')} autoCapitalize="none" keyboardType="url" />
          <Field label={tr('Countries you sell to (codes or ALL)')} value={f.countries} onChangeText={set('countries')} autoCapitalize="characters" />
          <Field label={tr('Stock (empty for no limit)')} value={f.stock} onChangeText={set('stock')} keyboardType="number-pad" />
          <Field label={tr('Returns policy')} value={f.returnsPolicy} onChangeText={set('returnsPolicy')} multiline />
          <Field label={tr('Support email')} value={f.supportEmail} onChangeText={set('supportEmail')} autoCapitalize="none" keyboardType="email-address" />
          <Field label={tr('Shipping note')} value={f.shippingNote} onChangeText={set('shippingNote')} />
          <Problem error={save.error} />
          <Button label={tr('SUBMIT PRODUCT')} busy={save.isPending} disabled={!f.title.trim() || !(parseFloat(f.price) >= 0) || !f.price.trim() || !f.countries.trim()} onPress={() => save.mutate()} />
        </View>
      ) : <Button secondary label={tr('NEW PRODUCT')} onPress={() => setAdding(true)} />}
      {(orders.data?.items ?? []).length ? <Heading>{tr('Orders')}</Heading> : null}
      <Problem error={ship.error ?? refund.error} />
      {(orders.data?.items ?? []).map(o => (
        <Card key={o.orderId} title={`${o.title} · ${tr(o.status)}`} detail={`${money(o.amountMinor, o.currency)}${o.at ? ` · ${day(o.at)}` : ''}`}>
          {o.shipTo ? <Muted>{`${tr('Ship to')}: ${typeof o.shipTo === 'string' ? o.shipTo : Object.values(o.shipTo).filter(Boolean).join(', ')}`}</Muted> : null}
          {o.status === 'paid' ? <><Field label={tr('Tracking link (optional)')} value={track[o.orderId] ?? ''} onChangeText={v => setTrack({ ...track, [o.orderId]: v })} autoCapitalize="none" keyboardType="url" /><Button label={tr('MARK AS SHIPPED')} busy={ship.isPending} onPress={() => ship.mutate(o)} /></> : null}
          {o.status !== 'refunded' ? <Button secondary label={tr('REFUND IN FULL')} busy={refund.isPending} onPress={() => refund.mutate(o)} /> : null}
        </Card>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  box: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.m, gap: spacing.s },
  strong: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  small: { color: colors.textMuted, fontSize: sizes.s },
  mono: { color: colors.text, fontSize: sizes.s, fontFamily: 'Menlo' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
});
