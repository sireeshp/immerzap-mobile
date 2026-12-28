/** One product: pick a variant, add it to the cart or the wishlist. */
import { Linking } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouteParams } from '@/components/sheetContext';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { api } from '@/api/http';
import { Body, Button, Chip, go, Heading, Loading, money, Muted, Problem, requireSignIn, Screen, useLeaveIfDisabled, Wrap } from '@/components/ui';
import type { Product } from '@/shop/api';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

export default function ProductScreen() {
  const id = useRouteParams<{ id: string }>().id.replace(/^printful_/, '');
  const { signedIn } = useSession();
  const client = useQueryClient();
  const [picked, setPicked] = useState('');
  const [qty, setQty] = useState(1);

  const product = useQuery({ queryKey: ['product', id], queryFn: () => api<Product>(`/commerce/products/${encodeURIComponent(id)}`) });
  const wishlist = useQuery({ queryKey: ['wishlist'], queryFn: () => api<{ items: { product_id: string }[] }>('/commerce/wishlist'), enabled: signedIn });
  const info = product.data?.info;
  const variants = info?.commerce.variants ?? [];
  const variant = variants.find(v => v.variantId === picked) ?? (variants.length === 1 ? variants[0] : undefined);
  // A partner's product is bought on the partner's site, through our tracked link: no cart, size or quantity here.
  const external = info?.commerce.checkoutType === 'external' ? (info.commerce.externalUrl ?? product.data?.purchase?.url) : undefined;
  const price = variant ? Math.round(Number(variant.retailPrice) * 100) : 0;

  const add = useMutation({
    mutationFn: () => api('/commerce/cart/items', {
      body: {
        product_id: id, variant_id: variant!.variantId, qty,
        title: variant!.name || info!.title, image_url: info!.thumbnailUrl,
      },
    }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['cart'] }),
  });
  const wish = useMutation({
    mutationFn: () => api('/commerce/wishlist', { body: { product_id: id } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['wishlist'] }),
  });
  useLeaveIfDisabled(product.error, add.error);
  const wished = wishlist.data?.items.some(w => w.product_id === id);

  return (
    <Screen title={info?.title ?? 'Product'}>
      {product.isLoading ? <Loading /> : null}
      <Problem error={product.error ?? add.error ?? wish.error} />
      {info ? (
        <>
          <ScrollView horizontal pagingEnabled>
            {info.commerce.imageUrls.map(url => <Image key={url} source={url} style={{ width: 280, height: 280 }} contentFit="contain" />)}
          </ScrollView>
          <Body>{price ? money(price, variant!.currency) : info.commerce.priceLabel}</Body>
          {external ? (
            <>
              <Button label={info.commerce.buttonLabel ?? product.data?.purchase?.label ?? tr('BUY')} onPress={() => Linking.openURL(external)} />
              {info.commerce.disclosure ? <Muted>{info.commerce.disclosure}</Muted> : null}
            </>
          ) : null}
          {!external && variants.length > 1 ? <Heading>{tr('Choose one')}</Heading> : null}
          {!external && variants.length > 1 ? (
            <Wrap>
              {variants.map(v => (
                <Chip key={v.variantId} label={[v.color, v.size].filter(Boolean).join(' ') || v.name} on={v.variantId === picked} disabled={!v.available} onPress={() => { setPicked(v.variantId); add.reset(); }} />
              ))}
            </Wrap>
          ) : null}
          {!external && !info.commerce.inStock ? <Muted>{tr('Out of stock.')}</Muted> : null}
          {!external ? <Wrap>
            <Chip label="−" disabled={qty <= 1} onPress={() => setQty(qty - 1)} />
            <Body>{qty}</Body>
            <Chip label="+" onPress={() => setQty(qty + 1)} />
          </Wrap> : null}
          {!external && variants.length > 1 && !variant ? <Muted>{tr('Choose an option above to add this to your cart.')}</Muted> : null}
          {!external ? <Button label={tr('ADD TO CART')} disabled={!price} busy={add.isPending} onPress={() => requireSignIn(signedIn) && add.mutate()} /> : null}
          {!external && add.isSuccess ? <Button secondary label={tr('ADDED · VIEW CART')} onPress={() => go('/shop/cart')} /> : null}
          {!external ? <Button secondary label={wished ? 'REMOVE FROM WISHLIST' : 'SAVE TO WISHLIST'} busy={wish.isPending} onPress={() => requireSignIn(signedIn) && wish.mutate()} /> : null}
        </>
      ) : null}
    </Screen>
  );
}
