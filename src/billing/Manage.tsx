/** Billing (what you pay, what you hold, invoices, codes) and the shop for add-ons and credit packs. Plans themselves are on the Plans screen. */
import { convertOffer } from '@/offers/api';
import { useDigitalCheckout } from '@/api/access';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, useEffect } from 'react';
import { AppState, Linking, Platform, Share } from 'react-native';
import { api, type Request } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { Body, Button, Card, Field, go, Heading, Loading, money, Muted, Problem, Screen, SignedIn, Windowed } from '@/components/ui';
import { confirm, day, openPayment } from '@/shop/api';
import { useSession } from '@/state/session';
import { buyProduct } from '@/purchases/store';
import { trialLine } from '@/billing/plans';
import { useStoreItems } from '@/purchases/useStoreItems';
import { tr } from '@/i18n/tr';

interface Sub { trial?: { active: boolean; endsOn: string; willRenewOn?: string | null; cancelAtPeriodEnd?: boolean } | null; planId: string; status: string; currentPeriodEnd?: string | null; cancelAtPeriodEnd: boolean; platform?: string | null; addons: string[] }
interface Addon { addonId: string; name: string; price_minor_units: number; currency: string }
interface Invoice { id: string; kind?: string; createdAt: string; description: string; amountMinor?: number; currency?: string; status?: string; hostedInvoiceUrl?: string; pdfUrl?: string }
interface Receipt { id: string; platform: string; productId: string; amount_minor_units?: number; currency?: string; verifiedAt: string }

const STORE = Platform.OS === 'ios' ? 'apple' : 'google';
const MANAGE = Platform.OS === 'ios'
  ? 'https://apps.apple.com/account/subscriptions'
  : 'https://play.google.com/store/account/subscriptions?package=com.immerzap.mobile';

interface Packs { items: (Addon & { grantsCredits: number })[]; websiteNote: { text: string; url: string } | null }

/** AI credit packs: bought in the store where there is one, or by card on the web where the server allows it. */
function Credits() {
  const packs = useQuery({ queryKey: ['credit-packs'], queryFn: () => api<Packs>('/credits/packs') });
  const note = packs.data?.websiteNote;
  const inStore = useStoreItems('ai_credits');
  const checkout = useDigitalCheckout();
  const buy = useMutation({ mutationFn: (sku: string) => buyProduct(sku), onSuccess: () => convertOffer() });
  const card = useMutation({
    mutationFn: async (id: string) =>
      openPayment((await api<{ checkoutUrl?: string }>(`/me/subscription/addons/${encodeURIComponent(id)}?hosted=true`, { method: 'POST' })).checkoutUrl),
  });
  if (!packs.data?.items.length && !note) return null;
  return (
    <>
      <Heading>{tr('AI credits')}</Heading>
      {packs.data?.items.map(p => {
        const store = inStore(p.addonId);
        const price = store?.price ?? money(p.price_minor_units, p.currency || 'USD');
        return (
          <Card key={p.addonId} icon="auto-awesome" title={`${p.grantsCredits} ${tr('AI credits')}`} detail={price}>
            {store ? <Button label={`${tr('BUY')} · ${price}`} busy={buy.isPending} onPress={() => buy.mutate(store.sku)} /> : null}
            {checkout ? <Button secondary={!!store} label={store ? tr('BUY ON THE WEB') : `${tr('BUY')} · ${price}`} busy={card.isPending} onPress={() => card.mutate(p.addonId)} /> : null}
          </Card>
        );
      })}
      {buy.isSuccess ? <Body>{tr('Done.')}</Body> : null}
      <Problem error={buy.error ?? card.error} />
      {note ? <Button secondary label={note.text.toUpperCase()} onPress={() => Linking.openURL(note.url)} /> : null}
    </>
  );
}

/** A product that comes with a digital item: claim the item once the product is bought. */
function Phygital() {
  const [id, setId] = useState('');
  const redeem = useMutation({
    mutationFn: () => api<{ digital_asset_url?: string }>(`/commerce/phygital/${encodeURIComponent(id.trim())}/redeem`, { method: 'POST' }),
  });
  const url = redeem.data?.digital_asset_url;
  return (
    <>
      <Heading>{tr('Item that came with a product')}</Heading>
      <Field label={tr('Code from the product')} value={id} onChangeText={v => { setId(v); redeem.reset(); }} autoCapitalize="none" />
      <Problem error={redeem.error} />
      {redeem.data ? <Body>{tr('Claimed.')}</Body> : null}
      {url?.startsWith('https://') ? <Button secondary label={tr('OPEN YOUR ITEM')} onPress={() => Linking.openURL(url)} /> : null}
      <Button secondary label={tr('CLAIM')} disabled={!id.trim()} busy={redeem.isPending} onPress={() => redeem.mutate()} />
    </>
  );
}

function useChanged() {
  const client = useQueryClient();
  return async () => {
    await client.invalidateQueries({ queryKey: ['subscription'] });
    await refreshAccount().catch(() => undefined);
  };
}

/** Add-ons and credit packs you can buy. */
export function AddonShop() {
  const addons = useQuery({ queryKey: ['addons'], queryFn: () => api<{ items: Addon[] }>('/me/subscription/addons') });
  const sub = useQuery({ queryKey: ['subscription'], queryFn: () => api<Sub>('/me/subscription') });
  const changed = useChanged();
  const checkout = useDigitalCheckout();
  const buy = useMutation({
    mutationFn: async (id: string) =>
      openPayment((await api<{ checkoutUrl?: string }>(`/me/subscription/addons/${encodeURIComponent(id)}?hosted=true`, { method: 'POST' })).checkoutUrl),
  });
  const inStore = useStoreItems('addon');
  const creditsInStore = useStoreItems('ai_credits');
  const storeBuy = useMutation({ mutationFn: (sku: string) => buyProduct(sku), onSuccess: changed });
  const held = sub.data?.addons ?? [];
  const packs = useQuery({ queryKey: ['credit-packs'], queryFn: () => api<Packs>('/credits/packs') });
  const packIds = new Set((packs.data?.items ?? []).map(p => p.addonId));
  const items = (addons.data?.items ?? []).filter(a => !creditsInStore(a.addonId) && !packIds.has(a.addonId) && !a.name.toLowerCase().startsWith('ai credits') && !held.includes(a.addonId));
  return (
    <>
      <Problem error={addons.error ?? buy.error ?? storeBuy.error} />
      {items.length ? <Heading>{tr('Add-ons')}</Heading> : null}
      <Windowed gap={12} items={items} noun="add-ons" render={a => {
        const store = inStore(a.addonId);
        return (
          <Card key={a.addonId} title={a.name} detail={store?.price ?? money(a.price_minor_units, a.currency)}>
            {store ? <Button label={`BUY · ${a.name.toUpperCase()}`} busy={storeBuy.isPending} onPress={() => storeBuy.mutate(store.sku)} /> : null}
            {checkout ? <Button secondary={!!store} label={store ? 'BUY ON THE WEB' : `BUY · ${a.name.toUpperCase()}`} busy={buy.isPending} onPress={() => buy.mutate(a.addonId)} />
              : store ? null : <Muted>{tr('Not sold in the app yet.')}</Muted>}
          </Card>
        );
      }} />
      <Credits />
    </>
  );
}

/** Your plan and what you hold, invoices and purchases, codes. */
export function Billing() {
  const userId = useSession().user?.userId;
  const [code, setCode] = useState('');
  const sub = useQuery({ queryKey: ['subscription'], queryFn: () => api<Sub>('/me/subscription') });
  const addons = useQuery({ queryKey: ['addons'], queryFn: () => api<{ items: Addon[] }>('/me/subscription/addons') });
  const receipts = useQuery({ queryKey: ['receipts'], queryFn: () => api<{ items: Receipt[] }>('/me/subscription/receipts') });
  const invoices = useQuery({ queryKey: ['invoices'], queryFn: () => api<{ items: Invoice[] }>('/me/invoices'), retry: false });
  const client = useQueryClient();
  const changed = useChanged();
  const act = useMutation({ mutationFn: ({ path, ...req }: Request & { path: string }) => api(path, req), onSuccess: changed });
  const redeem = useMutation({
    mutationFn: () => api<{ granted: string }>('/me/bundles/redeem', { body: { code: code.trim() } }),
    onSuccess: () => { setCode(''); client.invalidateQueries({ queryKey: ['my-passes'] }); return changed(); },
  });
  useEffect(() => {
    const back = AppState.addEventListener('change', s => { if (s === 'active') changed().catch(() => undefined); });
    return () => back.remove();
  }, []);
  const s = sub.data;
  const paid = !!s && s.planId !== 'free';
  const mine = (addons.data?.items ?? []).filter(a => s?.addons.includes(a.addonId));

  return (
    <>
      {sub.isLoading ? <Loading /> : null}
      <Problem error={sub.error ?? receipts.error ?? act.error} />
      {s ? (
        <Card
          icon="workspace-premium" title={`${s.planId.toUpperCase()} plan`}
          detail={[paid && s.status, paid && s.currentPeriodEnd && `${s.cancelAtPeriodEnd ? 'Ends' : 'Renews'} ${day(s.currentPeriodEnd)}`, paid && s.cancelAtPeriodEnd && 'Cancelled at period end', paid && s.platform && `Billed through ${s.platform}`].filter(Boolean).join(' · ') || null}
        >
          {s.trial?.active ? <Body>{trialLine(s.trial)}</Body> : null}
          <Button label={paid ? tr('CHANGE PLAN') : tr('SEE PLANS')} onPress={() => go('/account/plans')} />
          {paid && s.platform === STORE ? <Button secondary label={tr('CANCEL OR CHANGE IN THE STORE')} onPress={() => Linking.openURL(MANAGE)} /> : null}
          {paid && (s.platform === 'apple' || s.platform === 'google') && s.platform !== STORE ? <Muted>{`Change or cancel it in the ${s.platform} store.`}</Muted> : null}
          {paid && s.platform === 'stripe' && s.status === 'active' ? (
            <Button secondary label={tr('PAUSE')} busy={act.isPending} onPress={() => confirm('Pause your plan?', 'Plan benefits stop while it is paused.', () => act.mutate({ path: '/me/subscription/pause', method: 'POST' }))} />
          ) : null}
          {paid && s.platform === 'stripe' && !s.cancelAtPeriodEnd ? (
            <Button secondary label={tr('CANCEL PLAN')} busy={act.isPending} onPress={() => confirm('Cancel your plan?', 'It stays until the end of the paid period.', () => act.mutate({ path: '/me/subscription/cancel', method: 'POST' }))} />
          ) : null}
        </Card>
      ) : null}
      <Card icon="data-usage" title={tr('Usage')} detail={tr('Credits and what you spent them on')} onPress={() => go('/account/usage')} />

      {mine.length ? <Heading>{tr('Your add-ons')}</Heading> : null}
      {mine.map(a => (
        <Card key={a.addonId} title={a.name}>
          <Button secondary label={tr('REMOVE')} busy={act.isPending} onPress={() => confirm(`Remove ${a.name}?`, 'You lose it straight away.', () => act.mutate({ path: `/me/subscription/addons/${encodeURIComponent(a.addonId)}`, method: 'DELETE' }))} />
        </Card>
      ))}

      <Heading>{tr('Invoices and purchases')}</Heading>
      {receipts.data && !receipts.data.items.length && !invoices.data?.items.length ? <Muted>{tr('No receipts yet.')}</Muted> : null}
      <Windowed gap={12} items={invoices.data?.items ?? []} noun="invoices" render={i => {
        const link = i.hostedInvoiceUrl || i.pdfUrl;
        return (
          <Card key={i.id} icon="receipt-long" title={i.description}
            detail={[day(i.createdAt), i.amountMinor != null && money(i.amountMinor, i.currency || 'USD'), i.status].filter(Boolean).join(' · ')}
            onPress={link?.startsWith('https://') ? () => Linking.openURL(link) : undefined} />
        );
      }} />
      <Windowed gap={12} items={receipts.data?.items ?? []} noun="receipts" render={r => (
        <Card key={r.id} icon="receipt-long" title={r.productId} detail={[day(r.verifiedAt), r.platform, r.amount_minor_units != null && money(r.amount_minor_units, r.currency)].filter(Boolean).join(' · ')} />
      )} />

      <Heading>{tr('Gift card or voucher')}</Heading>
      <Field label={tr('Code')} value={code} onChangeText={v => { setCode(v); redeem.reset(); }} autoCapitalize="characters" />
      <Problem error={redeem.error} />
      {redeem.data ? <Body>{`Done. Your ${redeem.data.granted} is active.`}</Body> : null}
      <Button secondary label={tr('REDEEM')} disabled={!code.trim()} busy={redeem.isPending} onPress={() => redeem.mutate()} />

      <Phygital />

      <Heading>{tr('Your user ID')}</Heading>
      <Muted>{tr('Friends need this to send you gifts and collectables.')}</Muted>
      <Button secondary label={tr('SHARE MY ID')} disabled={!userId} onPress={() => Share.share({ message: userId! })} />
    </>
  );
}
