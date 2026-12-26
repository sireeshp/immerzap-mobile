/** Saved products. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/http';
import { useSession } from '@/state/session';
import { Card, Chip, go, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { productId, useProducts } from '@/shop/api';
import { tr } from '@/i18n/tr';

export default function WishlistScreen() {
  const client = useQueryClient();
  const { signedIn } = useSession();
  const list = useQuery({ queryKey: ['wishlist'], queryFn: () => api<{ items: { id: string; product_id: string }[] }>('/commerce/wishlist'), enabled: signedIn });
  const products = useProducts();
  const remove = useMutation({
    mutationFn: (id: string) => api('/commerce/wishlist', { body: { product_id: id } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['wishlist'] }),
  });
  useLeaveIfDisabled(products.error);

  return (
    <Screen
      title={tr('Wishlist')}
      list={{
        data: signedIn ? list.data?.items ?? [] : [],
        key: w => w.id,
        render: w => {
          const p = products.data?.items.find(x => productId(x) === w.product_id);
          return (
            <Card title={p?.info.title ?? 'Saved item'} detail={p?.info.commerce.priceLabel} onPress={() => go(`/shop/${encodeURIComponent(w.product_id)}`)}>
              <Wrap><Chip label={tr('Remove')} disabled={remove.isPending} onPress={() => remove.mutate(w.product_id)} /></Wrap>
            </Card>
          );
        },
      }}
    >
      <SignedIn why={tr('Sign in to save things you like.')}>
        {list.isLoading ? <Loading /> : null}
        <Problem error={list.error ?? remove.error} />
        {list.data && !list.data.items.length ? <Muted>{tr('Nothing saved yet.')}</Muted> : null}
      </SignedIn>
    </Screen>
  );
}
