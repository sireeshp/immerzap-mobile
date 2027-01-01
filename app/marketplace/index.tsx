/** Sponsored shelf: physical goods and services sold by advertisers. The seller is responsible; Immerzap promotes. Hidden when the server has it off. */
import { useMutation, useQuery } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import { Linking, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Heading, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled } from '@/components/ui';
import { colors, sizes } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Product { productId: string; title: string; description?: string; kind?: string; priceMinor: number; currency?: string; imageUrl?: string; seller?: string; stock?: number | null; returnsPolicy?: string; supportEmail?: string; shippingNote?: string; notice?: string; sponsored?: boolean }
interface Order { orderId: string; title: string; seller?: string; amountMinor: number; currency?: string; status: string; at?: string; trackingUrl?: string | null; notice?: string }
const money = (m: number, c?: string) => `${(m / 100).toFixed(2)}${c ? ` ${c}` : ''}`;

function Body() {
  const shelf = useQuery({ queryKey: ['marketplace', 'products'], retry: false, queryFn: () => api<{ items: Product[]; notice?: string }>('/marketplace/products') });
  const mine = useQuery({ queryKey: ['marketplace', 'orders'], enabled: shelf.isSuccess, retry: false, queryFn: () => api<{ items: Order[] }>('/marketplace/orders') });
  useLeaveIfDisabled(shelf.error);
  const buy = useMutation({ mutationFn: async (id: string) => { const r = await api<{ url?: string }>('/marketplace/buy', { body: { productId: id } }); if (!r.url) throw new Error(tr('Payment is not available right now.')); await WebBrowser.openBrowserAsync(r.url).catch(() => Linking.openURL(r.url!)); } });
  if (shelf.isLoading) return <Loading />;
  if (!shelf.isSuccess) return <Problem error={shelf.error} />;
  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: colors.textMuted, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 1 }}>{tr('SPONSORED')}</Text>
      {shelf.data.notice ? <Muted>{shelf.data.notice}</Muted> : null}
      <Problem error={buy.error} />
      {shelf.data.items.length === 0 ? <Muted>{tr('Nothing for sale in your country right now.')}</Muted> : null}
      {shelf.data.items.map(p => (
        <Card key={p.productId} title={p.title} image={p.imageUrl || undefined} detail={[`${money(p.priceMinor, p.currency)}`, p.seller, p.description].filter(Boolean).join(' · ')}>
          {p.shippingNote ? <Muted>{p.shippingNote}</Muted> : null}
          {p.returnsPolicy ? <Muted>{`${tr('Returns')}: ${p.returnsPolicy}`}</Muted> : null}
          {p.supportEmail ? <Muted>{`${tr('Support')}: ${p.supportEmail}`}</Muted> : null}
          {p.notice ? <Muted>{p.notice}</Muted> : null}
          <Button label={`${tr('BUY')} · ${money(p.priceMinor, p.currency)}`} busy={buy.isPending && buy.variables === p.productId} onPress={() => buy.mutate(p.productId)} />
        </Card>
      ))}
      {(mine.data?.items ?? []).length ? <Heading>{tr('Your orders')}</Heading> : null}
      {(mine.data?.items ?? []).map(o => (
        <Card key={o.orderId} title={`${o.title} · ${tr(o.status)}`} detail={[money(o.amountMinor, o.currency), o.seller, o.at ? new Date(o.at).toLocaleDateString() : ''].filter(Boolean).join(' · ')}>
          {o.trackingUrl ? <Button secondary label={tr('TRACK PARCEL')} onPress={() => { Linking.openURL(o.trackingUrl!).catch(() => undefined); }} /> : null}
        </Card>
      ))}
    </View>
  );
}

export default function Marketplace() {
  return <Screen title={tr('Sponsored shop')}><SignedIn why={tr('Sign in to shop.')}><Body /></SignedIn></Screen>;
}
