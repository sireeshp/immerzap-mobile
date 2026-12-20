import { api, as, enable, newUser, put, refused, rows, unique, type Account } from './helpers';

let owner: Account;
let buyer: Account;
const item = `nft_${unique()}`;
const auction = `nft_${unique()}`;

beforeAll(async () => {
  await enable('nft', 'auctions');
  owner = await newUser('Owner');
  await put('nft_holding', { id: item, owner_id: owner.userId, title: 'Golden boot', creator_id: owner.userId, minted_by: owner.userId, source: 'mint' });
  await put('nft_listing', { id: auction, owner_id: owner.userId, title: 'Match ball', status: 'listed', listing_type: 'auction', price_minor: 500, current_bid_minor: 0, currency: 'USD', ends_at: '2099-01-01T00:00:00+00:00' });
  buyer = await newUser('Buyer');
});

it('browses the market and opens an item', async () => {
  expect((await api<any>('/nft/browse')).items.map((n: any) => n.id)).toContain(auction);
  expect((await api<any>(`/nft/${auction}`)).listing_type).toBe('auction');
});

it('bids in an auction and refuses a lower bid', async () => {
  await api(`/nft/${auction}/bid`, { body: { amount_minor_units: 900, currency: 'USD' } });
  expect((await api<any>(`/nft/${auction}`)).current_bid_minor).toBe(900);
  expect((await refused(api(`/nft/${auction}/bid`, { body: { amount_minor_units: 800, currency: 'USD' } }))).status).toBe(400);
  expect((await api<any>('/nft/bids/me')).items.length).toBeGreaterThan(0);
});

it('makes, withdraws and accepts an offer', async () => {
  const offer = (amount: number) => api<any>(`/nft/${item}/offer`, { body: { amount_minor_units: amount, currency: 'USD' } });
  const first = await offer(1000);
  await api(`/nft/offers/${first.id}`, { method: 'DELETE' });
  const second = await offer(1500);
  expect((await api<any>('/nft/offers')).made.map((o: any) => o.status)).toEqual(expect.arrayContaining(['pending', 'withdrawn']));
  await as(owner);
  expect((await api<any>('/nft/offers')).received.map((o: any) => o.id)).toContain(second.id);
  await api(`/nft/offers/${second.id}/accept`, { method: 'POST' });
  await as(buyer);
  const accepted = (await api<any>('/nft/offers')).made.find((o: any) => o.id === second.id);
  expect(accepted.status).toBe('accepted');
  expect(accepted.pay_by).toBeTruthy();
  // No card processor here: the refusal must come back as words to show.
  const error = await refused(api(`/nft/${item}/buy?hosted=true`, { method: 'POST' }));
  expect(error.message.length).toBeGreaterThan(0);
});

it('wears a free item and will not pay from an empty wallet', async () => {
  const { items } = await api<any>('/wardrobe/catalogue');
  const free = items.find((i: any) => !i.priceMinor);
  const paid = items.find((i: any) => i.priceMinor);
  if (free) {
    expect(await api<any>('/wardrobe/purchase', { body: { itemId: free.id, useImrz: false, hosted: true } })).toEqual({ ok: true });
    await api('/me/wardrobe/equip', { body: { itemId: free.id } });
    expect((await api<any>('/me/wardrobe')).equipped[free.slot]).toBe(free.id);
    await api('/me/wardrobe/unequip', { body: { slot: free.slot } });
    expect((await api<any>('/me/wardrobe')).equipped[free.slot]).toBeFalsy();
  }
  expect((await refused(api('/wardrobe/purchase', { body: { itemId: paid.id, useImrz: true, hosted: true } }))).status).toBe(402);
});

it('shows stadiums and writes on a friend’s wall', async () => {
  expect((await api<any>('/me/stadium')).level).toBeGreaterThanOrEqual(1);
  const { upgrades } = await api<any>('/stadium/catalogue');
  expect((await refused(api('/stadium/upgrade', { body: { upgradeId: upgrades[0].id, useImrz: true, hosted: true } }))).status).toBe(402);
  await api(`/users/${owner.userId}/stadium/graffiti`, { body: { text: 'Great ground' } });
  await api(`/users/${owner.userId}/stadium/mailbox`, { body: { text: '2-1' } });
  expect((await api<any>(`/users/${owner.userId}/stadium`)).graffiti[0]).toEqual(expect.objectContaining({ text: 'Great ground', from: buyer.userId }));
});

it('lists a friend who is online, with what they are doing', async () => {
  await api(`/users/${owner.userId}/follow`, { method: 'POST' });
  await as(owner);
  await api(`/users/${buyer.userId}/follow`, { method: 'POST' });
  await put('presence', { id: buyer.userId, user_id: buyer.userId, seen_at: new Date().toISOString().replace('Z', '+00:00'), activity: { type: 'casino', name: 'Casino' } });
  const { items } = await api<any>('/me/friends/online');
  expect(items).toEqual([expect.objectContaining({ userId: buyer.userId, activity: { type: 'casino', name: 'Casino' } })]);
  await as(buyer);
});

it('answers a wallet top-up with a fee breakdown or a clear refusal', async () => {
  expect((await api<any>('/wallet')).balance_minor_units).toBe(0);
  const error = await refused(api('/wallet/topup', { body: { amount_minor_units: 1000, currency: 'USD', hosted: true } }));
  expect(error.message.length).toBeGreaterThan(0);
  expect(await rows('WalletLedger', { user_id: buyer.userId })).toHaveLength(0);
});
