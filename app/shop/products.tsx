/** Merchandise: everything on sale, and the way to your cart and orders. */
import { Image } from 'expo-image';
import { Card, go, Loading, Muted, Problem, Screen, useLeaveIfDisabled, Wrap, Chip } from '@/components/ui';
import { productId, useCart, useProducts } from '@/shop/api';
import { tr } from '@/i18n/tr';

export default function ShopScreen() {
  const products = useProducts();
  const cart = useCart();
  useLeaveIfDisabled(products.error, cart.error);
  const count = cart.data?.items.reduce((n, i) => n + i.qty, 0);

  return (
    <Screen
      title={tr('Shop')}
      list={{
        data: products.data?.items ?? [],
        key: p => p.contentId,
        render: p => (
          <Card title={p.info.title} detail={p.info.commerce.priceLabel} onPress={() => go(`/shop/${encodeURIComponent(productId(p))}`)}>
            {p.info.thumbnailUrl ? <Image source={p.info.thumbnailUrl} style={{ height: 180 }} contentFit="contain" /> : null}
          </Card>
        ),
      }}
    >
      <Wrap>
        <Chip label={count ? `Cart (${count})` : 'Cart'} onPress={() => go('/shop/cart')} />
        <Chip label={tr('Wishlist')} onPress={() => go('/shop/wishlist')} />
        <Chip label={tr('Orders')} onPress={() => go('/shop/orders')} />
        <Chip label={tr('Auctions')} onPress={() => go('/shop/auctions')} />
        <Chip label={tr('Match drops')} onPress={() => go('/shop/moments')} />
        <Chip label={tr('Coupons')} onPress={() => go('/shop/coupons')} />
        <Chip label={tr('Design your own')} onPress={() => go('/shop/design')} />
      </Wrap>
      {products.isLoading ? <Loading /> : null}
      <Problem error={products.error} />
      {products.data && !products.data.items.length ? <Muted>{tr('Nothing on sale right now.')}</Muted> : null}
    </Screen>
  );
}
