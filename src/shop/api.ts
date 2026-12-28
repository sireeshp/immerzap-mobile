/** Shop types and the few things more than one screen needs. */
import { useQuery } from '@tanstack/react-query';
import { Alert, Linking } from 'react-native';
import { api } from '@/api/http';
import { useSession } from '@/state/session';

export interface Variant { variantId: string; name: string; size?: string; color?: string; retailPrice: string; currency: string; available: boolean }
export interface Product {
  contentId: string;
  purchase?: { type?: string; url?: string; label?: string };
  info: {
    title: string;
    thumbnailUrl?: string;
    commerce: { currency: string; price: number | null; priceLabel: string; inStock: boolean; imageUrls: string[]; variants: Variant[]; /** "external": a partner's product, bought on the partner's site. */ checkoutType?: string; externalUrl?: string; buttonLabel?: string; brand?: string; disclosure?: string };
  };
}
export interface CartItem { id: string; product_id: string; variant_id?: string; qty: number; unit_price_minor: number; currency: string; title?: string; image_url?: string }
export interface Cart { items: CartItem[]; subtotal_minor_units: number; currency: string; promo_code?: string; promo_error?: string; discount_minor_units?: number; total_minor_units?: number }

/** The list says `printful_123`; the product, cart and wishlist routes want `123`. */
export const productId = (p: Product) => p.contentId.replace(/^printful_/, '');

export const useProducts = () =>
  useQuery({ queryKey: ['products'], queryFn: () => api<{ items: Product[] }>('/commerce/products') });

export function useCart() {
  const { signedIn } = useSession();
  return useQuery({ queryKey: ['cart'], queryFn: () => api<Cart>('/commerce/cart'), enabled: signedIn });
}

export const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString() : '');

export const confirm = (title: string, message: string, yes: () => void) =>
  Alert.alert(title, message, [{ text: 'Keep', style: 'cancel' }, { text: 'Yes', style: 'destructive', onPress: yes }]);

/** Card payment for physical goods is taken on Stripe's page, in the system browser. */
export async function openPayment(url?: string) {
  if (!url?.startsWith('https://')) throw new Error('Card payment is not available right now.');
  await Linking.openURL(url);
}
