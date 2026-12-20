import { renewSignIn, signInWithPassword, signOut } from '@/auth/signIn';
import { removeFromAccount, saveToAccount } from '@/downloads/saved';
import { getSession } from '@/state/session';
import { api, as, newUser, otp, put, refused, rows, unique, type Account } from './helpers';

let me: Account;
beforeAll(async () => { me = await newUser('Ada'); });

it('signs in again, renews the token and signs out', async () => {
  await signOut();
  expect(getSession().token).toBeNull();
  await signInWithPassword(me.email, 'Correct-horse-battery-9');
  expect(getSession().user?.userId).toBe(me.userId);
  await renewSignIn();
  expect((await api<any>('/auth/me')).user.userId).toBe(me.userId);
  me.token = getSession().token!;
});

it('refuses a wrong password in words', async () => {
  await signOut();
  const error = await refused(signInWithPassword(me.email, 'nope-nope-nope'));
  expect(error.status).toBe(401);
  // Signing out ended that token, so sign in afresh.
  await signInWithPassword(me.email, 'Correct-horse-battery-9');
  me.token = getSession().token!;
});

it('changes the email and the phone with the codes sent to them', async () => {
  for (const [kind, key, value] of [['email', 'newEmail', `new.${unique()}@example.com`], ['phone', 'newPhone', `+1415${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`]]) {
    await api(`/me/${kind}`, { body: { [key]: value } });
    const code = await otp(value);
    expect((await refused(api(`/me/${kind}/verify`, { body: { code: code === '000000' ? '111111' : '000000' } }))).status).toBe(400);
    expect(await api<any>(`/me/${kind}/verify`, { body: { code } })).toEqual({ [kind]: value });
    expect((await api<any>('/me/account'))[kind]).toBe(value);
    if (kind === 'email') me.email = value;
  }
});

it('chooses a profile picture', async () => {
  const id = `av_${unique()}`;
  await put('avatar', { id, image_url: 'https://cdn.immerzap.com/a.png' });
  expect((await api<any>('/me/avatars')).items.map((a: any) => a.id)).toContain(id);
  await api('/me/avatar', { method: 'PUT', body: { avatarId: id } });
  expect((await api<any>('/me/avatars')).selectedId).toBe(id);
});

it('shows earnings from the wallet ledger', async () => {
  await put('WalletLedger', { id: `wl_${unique()}`, user_id: me.userId, kind: 'credit_tip', asset: 'cash', amount_minor_units: 250, currency: 'USD', created_at: new Date().toISOString() });
  const earnings = await api<any>('/me/earnings');
  expect(earnings.totalMinor).toBe(250);
  expect(earnings.bySource).toEqual({ tips: 250 });
  expect(earnings.items[0].source).toBe('tips');
});

it('accepts and leaves a family invitation', async () => {
  const owner = await newUser('Owner');
  await put('subscription_family', { id: owner.userId, owner_id: owner.userId, members: [{ email: me.email, status: 'invited', invitedAt: new Date().toISOString() }] });
  await as(me);
  expect((await api<any>('/me/family-invites')).items).toEqual([expect.objectContaining({ ownerId: owner.userId, status: 'invited' })]);
  await api(`/me/family-invites/${owner.userId}/accept`, { method: 'POST' });
  expect((await api<any>('/me/family-invites')).items[0].status).toBe('joined');
  await api(`/me/family-invites/${owner.userId}/decline`, { method: 'POST' });
  expect((await api<any>('/me/family-invites')).items).toEqual([]);
});

it('keeps and removes saved replays and downloads', async () => {
  for (const [list, table] of [['replays', 'saved_replay'], ['downloads', 'saved_download']] as const) {
    await saveToAccount(list, { contentId: 'c1', title: 'Final', thumbnailUrl: 'https://cdn.immerzap.com/t.png' });
    expect(await rows(table, { user_id: me.userId })).toHaveLength(1);
    await removeFromAccount(list, 'c1');
    expect(await rows(table, { user_id: me.userId })).toHaveLength(0);
  }
});

it('reads the welcome screens and saves interests', async () => {
  expect((await api<any>('/onboarding/welcome')).slides.length).toBeGreaterThan(0);
  expect((await api<any>('/onboarding/walkthrough')).slides.length).toBeGreaterThan(0);
  const { groups } = await api<any>('/onboarding/preferences/taxonomy');
  expect(groups.map((g: any) => g.groupId)).toEqual(expect.arrayContaining(['sports', 'interests']));
  const picked = Object.fromEntries(groups.map((g: any) => [g.groupId, [g.options[0]?.value].filter(Boolean)]));
  await api('/me/preferences', { body: { sports: [], teams: [], creators: [], interests: [], ...picked } });
  expect(await rows('user_preferences', { user_id: me.userId })).toHaveLength(1);
});

it('lists credit packs and the plan', async () => {
  const packs = await api<any>('/credits/packs');
  expect(Array.isArray(packs.items)).toBe(true);
  expect(packs).toHaveProperty('websiteNote');
  expect((await api<any>('/me/subscription')).planId).toBe('free');
  expect((await api<any>('/me/subscription/addons')).items).toBeDefined();
});

it('claims the digital item of a bought product, once', async () => {
  const bundle = `phy_${unique()}`;
  await put('phygital_bundle', { id: bundle, product_id: 'p9', digital_asset_url: 'https://cdn.immerzap.com/item.glb' });
  const claim = () => api<any>(`/commerce/phygital/${bundle}/redeem`, { method: 'POST' });
  expect((await refused(claim())).status).toBe(403);
  const order = `o_${unique()}`;
  await put('Order', { id: order, user_id: me.userId, status: 'paid' });
  await put('OrderLine', { id: `l_${unique()}`, order_id: order, product_id: 'p9', qty: 1 });
  expect((await claim()).digital_asset_url).toBe('https://cdn.immerzap.com/item.glb');
  expect((await refused(claim())).status).toBe(409);
});

it('starts an identity check', async () => {
  await newUser('Kyc', false);
  const { items } = await api<any>('/me/kyc/document-types');
  const session = await api<any>('/me/kyc/session', { body: { document_type: items[0].id } });
  // Without Stripe Identity or photo storage configured there is nothing to open here.
  expect(session).toHaveProperty('status');
  expect((await api<any>('/me/kyc/status'))).toHaveProperty('status');
  await as(me);
});
