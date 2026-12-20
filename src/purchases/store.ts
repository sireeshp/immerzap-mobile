/** Plans, creator channels, passes, add-ons, AI credits and wallet money bought through the App Store or Google Play, delivered only once the server accepts them. */
import * as SecureStore from 'expo-secure-store';
import {
  fetchProducts, finishTransaction, getAvailablePurchases, getPendingTransactionsIOS, getReceiptDataIOS, initConnection,
  purchaseErrorListener, purchaseUpdatedListener, requestPurchase, type Purchase,
} from 'expo-iap';
import { Platform } from 'react-native';
import { api, ApiError } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { getSession } from '@/state/session';

// Who started the purchase in flight, so it is never delivered to someone else who signs in later.
const BUYER = 'immerzap_iap_buyer';
const platform = Platform.OS === 'ios' ? 'apple' : 'google';

export interface StorePlan { productId: string; sku: string; name: string; price?: string; offerToken?: string }

export async function loadStorePlans(): Promise<StorePlan[]> {
  const listed = await api<{ available: boolean; items: StorePlan[] }>('/commerce/store-products');
  if (!listed.available || !listed.items.length) return [];
  const found = await loadSubscriptions(listed.items.map(i => i.sku));
  return listed.items.flatMap(item => {
    const product = found.find(p => p.sku === item.sku);
    return product ? [{ ...item, ...product }] : [];
  });
}

/** What is bought once rather than by subscription. */
export type StoreType = 'wallet' | 'ai_credits' | 'addon' | 'pass';

/** One-off items of these kinds the server sells through this store, with the store's price. Empty until the store has them. */
export async function loadStoreItems(...types: StoreType[]): Promise<StorePlan[]> {
  if (Platform.OS === 'web') return [];
  const listed = await api<{ available: boolean; items: (StorePlan & { productType?: string })[] }>('/commerce/store-products');
  const packs = listed.available ? listed.items.filter(i => types.includes(i.productType as StoreType)) : [];
  if (!packs.length) return [];
  await initConnection();
  const found = (await fetchProducts({ skus: packs.map(p => p.sku), type: 'in-app' })) ?? [];
  return packs.flatMap(pack => {
    const product: any = found.find((p: any) => p.id === pack.sku);
    return product ? [{ ...pack, price: product.displayPrice }] : [];
  });
}

export type StoreSub = Pick<StorePlan, 'sku' | 'price' | 'offerToken'>;

/** What the store sells of these product ids, with its own price for each. */
export async function loadSubscriptions(skus: string[]): Promise<StoreSub[]> {
  if (!skus.length || Platform.OS === 'web') return [];
  await initConnection();
  const found = (await fetchProducts({ skus, type: 'subs' })) ?? [];
  return found.map((p: any) => ({ sku: p.id, price: p.displayPrice, offerToken: p.subscriptionOffers?.[0]?.offerTokenAndroid }));
}

async function deliver(purchase: Purchase) {
  const receipt = platform === 'apple' ? await getReceiptDataIOS().catch(() => undefined) : undefined;
  let entitlement: string | null;
  try {
    ({ entitlement } = await api<{ entitlement: string | null }>('/commerce/verify', {
      body: {
        platform,
        productId: purchase.productId,
        transactionId: purchase.id,
        purchaseToken: purchase.purchaseToken ?? undefined,
        receipt,
      },
    }));
  } catch (e) {
    // An ended subscription is not a failed purchase: close it rather than sending it for ever.
    if (e instanceof ApiError && e.detail === 'subscription_not_active') {
      await finishTransaction({ purchase, isConsumable: false });
      await SecureStore.deleteItemAsync(BUYER);
      return;
    }
    throw e;
  }
  // The server answers 200 for a product it does not know, having granted nothing.
  if (!entitlement) throw new Error('The server has not added this purchase yet. It stays with the store and will be tried again.');
  // Only now: an unfinished purchase is offered again, so nothing paid for gets lost.
  await finishTransaction({ purchase, isConsumable: entitlement === 'wallet' || entitlement === 'credits' });
  await SecureStore.deleteItemAsync(BUYER);
  await refreshAccount().catch(() => undefined);
}

/** Opens the store's sheet and waits until the server has the purchase. Resolves too if the person cancels. */
async function purchase(sku: string, request: Parameters<typeof requestPurchase>[0]): Promise<void> {
  const userId = getSession().user?.userId;
  if (!userId) throw new Error('Sign in to buy');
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
      if (p.productId !== sku) return;
      if (p.purchaseState === 'pending') done(new Error('The purchase is waiting for approval in the store.'));
      else deliver(p).then(() => done(), done);
    });
    const failed = purchaseErrorListener(e => done(e.code === 'user-cancelled' ? undefined : new Error(e.message)));
    requestPurchase(request).catch(done);
  });
}

export const buyPlan = (plan: StoreSub) => purchase(plan.sku, {
  type: 'subs',
  request: {
    apple: { sku: plan.sku },
    google: {
      skus: [plan.sku],
      subscriptionOffers: plan.offerToken ? [{ sku: plan.sku, offerToken: plan.offerToken }] : [],
    },
  },
});

export const buyProduct = (sku: string) => purchase(sku, { type: 'in-app', request: { apple: { sku }, google: { skus: [sku] } } });

/** Sends the store's purchases to the server again. `all` is the Restore button. */
export async function recoverPurchases(all = false): Promise<number> {
  const userId = getSession().user?.userId;
  if (!userId || Platform.OS === 'web') return 0;
  if (!all && (await SecureStore.getItemAsync(BUYER)) !== userId) return 0;
  await initConnection();
  const pending = Platform.OS === 'ios' ? (((await getPendingTransactionsIOS()) ?? []) as Purchase[]) : [];
  const owned = new Map([...((await getAvailablePurchases()) ?? []), ...pending].map(p => [p.id, p]));
  let delivered = 0;
  let failure: unknown;
  for (const p of owned.values()) {
    await deliver(p).then(() => { delivered++; }, e => { failure = e; });
  }
  if (failure) throw failure;
  return delivered;
}
