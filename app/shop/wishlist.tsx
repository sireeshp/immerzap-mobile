/** Saved products. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Card, Chip, go, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { productId, useProducts } from '@/shop/api';

function Saved() {
  const client = useQueryClient();
  const list = useQuery({ queryKey: ['wishlist'], queryFn: () => api<{ items: { id: string; product_id: string }[] }>('/commerce/wishlist') });
  const products = useProducts();
  const remove = useMutation({
    mutationFn: (id: string) => api('/commerce/wishlist', { body: { product_id: id } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['wishlist'] }),
  });
  useLeaveIfDisabled(products.error);

  return (
    <>
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error ?? remove.error} />
      {list.data && !list.data.items.length ? <Muted>Nothing saved yet.</Muted> : null}
      {list.data?.items.map(w => {
        const p = products.data?.items.find(x => productId(x) === w.product_id);
        return (
          <Card key={w.id} title={p?.info.title ?? 'Saved item'} detail={p?.info.commerce.priceLabel} onPress={() => go(`/shop/${encodeURIComponent(w.product_id)}`)}>
            <Wrap><Chip label="Remove" disabled={remove.isPending} onPress={() => remove.mutate(w.product_id)} /></Wrap>
          </Card>
        );
      })}
    </>
  );
}

export default function WishlistScreen() {
  return (
    <Screen title="Wishlist">
      <SignedIn why="Sign in to save things you like."><Saved /></SignedIn>
    </Screen>
  );
}
