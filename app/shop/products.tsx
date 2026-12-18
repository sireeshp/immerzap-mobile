/** Merchandise: everything on sale, and the way to your cart and orders. */
import { Image } from 'expo-image';
import { Card, go, Loading, Muted, Problem, Screen, useLeaveIfDisabled, Wrap, Chip } from '@/components/ui';
import { productId, useCart, useProducts } from '@/shop/api';

export default function ShopScreen() {
  const products = useProducts();
  const cart = useCart();
  useLeaveIfDisabled(products.error, cart.error);
  const count = cart.data?.items.reduce((n, i) => n + i.qty, 0);

  return (
    <Screen title="Shop">
      <Wrap>
        <Chip label={count ? `Cart (${count})` : 'Cart'} onPress={() => go('/shop/cart')} />
        <Chip label="Wishlist" onPress={() => go('/shop/wishlist')} />
        <Chip label="Orders" onPress={() => go('/shop/orders')} />
        <Chip label="Auctions" onPress={() => go('/shop/auctions')} />
        <Chip label="Match drops" onPress={() => go('/shop/moments')} />
        <Chip label="Coupons" onPress={() => go('/shop/coupons')} />
        <Chip label="Design your own" onPress={() => go('/shop/design')} />
      </Wrap>
      {products.isLoading ? <Loading /> : null}
      <Problem error={products.error} />
      {products.data && !products.data.items.length ? <Muted>Nothing on sale right now.</Muted> : null}
      {products.data?.items.map(p => (
        <Card key={p.contentId} title={p.info.title} detail={p.info.commerce.priceLabel} onPress={() => go(`/shop/${encodeURIComponent(productId(p))}`)}>
          {p.info.thumbnailUrl ? <Image source={p.info.thumbnailUrl} style={{ height: 180 }} contentFit="contain" /> : null}
        </Card>
      ))}
    </Screen>
  );
}
