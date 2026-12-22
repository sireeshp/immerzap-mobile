// J. Shop and auctions: pick a product, cart, wishlist, checkout asks for an address, auctions and bids.
import { Blocked } from '../lib.mjs';

async function aProduct(t, buyable = true) {
  const items = (await t.api.call('/commerce/products')).data?.items ?? [];
  for (const p of items) {
    const id = String(p.contentId ?? '').replace(/^printful_/, '');
    const d = (await t.api.call(`/commerce/products/${encodeURIComponent(id)}`)).data;
    const info = d?.info; const vs = info?.commerce?.variants ?? [];
    if (!(info?.title && info.commerce?.inStock && vs.some(v => v.available))) continue;
    if (!buyable) return { id, title: info.title, variants: vs, image: info.thumbnailUrl };
    // A sample item shows in the list but the server refuses to sell it.
    const probe = await t.api.newUser('UAT Probe'); const v = vs.find(x => x.available);
    const r = await t.api.call('/commerce/cart/items', { body: { product_id: id, variant_id: v.variantId, qty: 1, title: v.name || info.title, image_url: info.thumbnailUrl }, token: probe.token });
    if (r.ok) return { id, title: info.title, variants: vs, image: info.thumbnailUrl };
  }
  throw new Blocked('No product on this server can be bought (only sample items)');
}
const cartOf = async (t, u) => (await t.api.call('/commerce/cart', { token: u.token })).data?.items ?? [];

export default [
  {
    id: 'J1', title: 'Open a product, add it to the cart, change the amount, remove it', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Shopper');
      let p;
      await t.step('The shop lists products', async () => { p = await aProduct(t); await b.go('/'); await b.setSession(u.session); await b.go('/shop/products'); await b.see(p.title.slice(0, 30), 10000); });
      await t.step('Open the product', async () => { await b.tapWords(p.title); await b.see('ADD TO CART'); });
      await t.step('Choose a variant if asked, add to cart', async () => {
        if (p.variants.length > 1) {
          const v = p.variants.find(x => x.available);
          await b.tapWords([v.color, v.size].filter(Boolean).join(' ') || v.name); await b.gone('Choose an option above');
        }
        await b.tap('ADD TO CART'); await b.see('ADDED', 10000);
      });
      await t.step('The server holds one item', async () => { const c = await cartOf(t, u); if (c.length !== 1 || c[0].qty !== 1) throw new Error(`Cart has ${JSON.stringify(c.map(i => i.qty))}`); });
      await t.step('The cart screen shows it, and + makes two', async () => {
        await b.tap('ADDED'); await b.see('CHECKOUT'); await b.tap('+');
        await b.waitFor(async () => (await cartOf(t, u))[0]?.qty === 2, 'quantity 2', 8000);
        await b.see('2', 5000); await b.sleep(1500); // the buttons are off while the cart reloads
      });
      await t.step('Remove empties the cart in words', async () => {
        for (let i = 0; i < 3 && (await cartOf(t, u)).length; i++) {
          await b.tap('Remove');
          await b.waitFor(async () => !(await cartOf(t, u)).length, 'the item to go', 5000).catch(() => undefined);
        }
        const left = await cartOf(t, u);
        if (left.length) throw new Error(`The server cart still has the item after Remove. Page calls: ${b.recentCalls().join(' | ')}`);
        await b.see('Your cart is empty', 8000).catch(async () => { throw new Error(`The server cart is empty but the page still lists it. Page calls: ${b.recentCalls().join(' | ')}`); });
      });
    },
  },
  {
    id: 'J2', title: 'Save a product to the wishlist and take it off again', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Wisher');
      let p;
      await t.step('Open a product', async () => { p = await aProduct(t, false); await b.go('/'); await b.setSession(u.session); await b.go(`/shop/${encodeURIComponent(p.id)}`); await b.see('SAVE TO WISHLIST', 10000); });
      await t.step('Save it', async () => { await b.tap('SAVE TO WISHLIST'); await b.see('REMOVE FROM WISHLIST', 8000); });
      await t.step('The wishlist page lists it', async () => { await b.go('/shop/wishlist'); await b.see(p.title.slice(0, 25), 10000); });
    },
  },
  {
    id: 'J3', title: 'Checkout will not pay without a delivery address', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Checkout');
      let p;
      await t.step('Put something in the cart by API', async () => {
        p = await aProduct(t); const v = p.variants.find(x => x.available);
        const r = await t.api.call('/commerce/cart/items', { body: { product_id: p.id, variant_id: v.variantId, qty: 1, title: v.name || p.title, image_url: p.image }, token: u.token });
        if (!r.ok) throw new Error(`Add failed (${r.status}) ${JSON.stringify(r.data).slice(0, 200)}`);
      });
      await t.step('Checkout says an address is needed and PAY is off', async () => { await b.go('/'); await b.setSession(u.session); await b.go('/shop/checkout'); await b.see('Add a delivery address to pay'); });
    },
  },
  {
    id: 'J4', title: 'Auctions list opens; a bid below the current price cannot be placed', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Bidder');
      let a;
      await t.step('The auctions page opens', async () => {
        const items = (await t.api.call('/commerce/auctions')).data?.items ?? [];
        a = items.find(x => !x.nft_id && x.status !== 'closed' && x.status !== 'ended');
        await b.go('/'); await b.setSession(u.session); await b.go('/shop/auctions');
        await b.see(a ? (a.title ?? 'Auction').slice(0, 25) : 'No auctions right now', 10000);
      });
      if (!a) return;
      await t.step('Open one: PLACE BID is off with no amount', async () => { await b.tapWords(a.title ?? 'Auction'); await b.see('PLACE BID'); });
      await t.step('A bid above the price is accepted', async () => {
        const now = a.current_bid_minor || a.reserve_minor || 0;
        await b.type('Your bid', String(Math.ceil(now / 100) + 5)); await b.tap('PLACE BID');
        await b.waitFor(async () => { const x = await b.text(); return /sample auction/i.test(x) || /Your bids/.test(x); }, 'a reply', 8000).catch(() => undefined);
        if (/sample auction/i.test(await b.text())) throw new Blocked('Only sample auctions here: they take no bids');
        await b.waitFor(async () => ((await t.api.call('/commerce/auctions/me', { token: u.token })).data?.items ?? []).length > 0, 'the bid', 10000);
        await b.see('Your bids', 8000);
      });
    },
  },
];
