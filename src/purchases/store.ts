/** Plans bought through the App Store or Google Play, delivered only once the server accepts them. */
import * as SecureStore from 'expo-secure-store';
import {
  fetchProducts, finishTransaction, getAvailablePurchases, getReceiptDataIOS, initConnection,
  purchaseErrorListener, purchaseUpdatedListener, requestPurchase, type Purchase,
} from 'expo-iap';
import { Platform } from 'react-native';
import { api } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { getSession } from '@/state/session';

// Who started the purchase in flight, so it is never delivered to someone else who signs in later.
const BUYER = 'immerzap_iap_buyer';
const platform = Platform.OS === 'ios' ? 'apple' : 'google';

export interface StorePlan { productId: string; sku: string; name: string; price?: string; offerToken?: string }

export async function loadStorePlans(): Promise<StorePlan[]> {
  const listed = await api<{ available: boolean; items: StorePlan[] }>('/commerce/store-products');
  if (!listed.available || !listed.items.length) return [];
  await initConnection();
  const found = (await fetchProducts({ skus: listed.items.map(i => i.sku), type: 'subs' })) ?? [];
  return listed.items.flatMap(item => {
    const product: any = found.find(p => p.id === item.sku);
    if (!product) return [];
    return [{ ...item, price: product.displayPrice, offerToken: product.subscriptionOffers?.[0]?.offerTokenAndroid }];
  });
}

async function deliver(purchase: Purchase) {
  const receipt = platform === 'apple' ? await getReceiptDataIOS().catch(() => undefined) : undefined;
  await api('/commerce/verify', {
    body: {
      platform,
      productId: purchase.productId,
      transactionId: purchase.id,
      purchaseToken: purchase.purchaseToken ?? undefined,
      receipt,
    },
  });
  // Only now: an unfinished purchase is offered again, so nothing paid for gets lost.
  await finishTransaction({ purchase, isConsumable: false });
  await SecureStore.deleteItemAsync(BUYER);
  await refreshAccount().catch(() => undefined);
}

export async function buyPlan(plan: StorePlan): Promise<void> {
  const userId = getSession().user?.userId;
  if (!userId) throw new Error('Sign in to subscribe');
  await initConnection();
  await SecureStore.setItemAsync(BUYER, userId);
  await new Promise<void>((resolve, reject) => {
    const done = (error?: unknown) => {
      updated.remove();
      failed.remove();
      if (error) reject(error);
      else resolve();
    };
    const updated = purchaseUpdatedListener(p => {
      if (p.productId !== plan.sku) return;
      if (p.purchaseState === 'pending') done(new Error('The purchase is waiting for approval in the store.'));
      else deliver(p).then(() => done(), done);
    });
    const failed = purchaseErrorListener(e => done(e.code === 'user-cancelled' ? undefined : new Error(e.message)));
    requestPurchase({
      type: 'subs',
      request: {
        apple: { sku: plan.sku },
        google: {
          skus: [plan.sku],
          subscriptionOffers: plan.offerToken ? [{ sku: plan.sku, offerToken: plan.offerToken }] : [],
        },
      },
    }).catch(done);
  });
}

/** Sends the store's purchases to the server again. `all` is the Restore button. */
export async function recoverPurchases(all = false): Promise<number> {
  const userId = getSession().user?.userId;
  if (!userId || Platform.OS === 'web') return 0;
  if (!all && (await SecureStore.getItemAsync(BUYER)) !== userId) return 0;
  await initConnection();
  const owned = (await getAvailablePurchases()) ?? [];
  for (const purchase of owned) await deliver(purchase);
  return owned.length;
}
