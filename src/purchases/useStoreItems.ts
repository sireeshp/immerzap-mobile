import { useQuery } from '@tanstack/react-query';
import { loadStoreItems, type StoreType } from './store';

/** The store's one-off items of these kinds, looked up by the server's product id. */
export function useStoreItems(...types: StoreType[]) {
  const items = useQuery({ queryKey: ['store-items', ...types], queryFn: () => loadStoreItems(...types), retry: false });
  return (productId: string) => items.data?.find(i => i.productId === productId);
}
