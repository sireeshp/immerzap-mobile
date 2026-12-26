// What a scenario can do: open pages, tap, type, look for words, call the API as a test helper, take a picture.
// The browser is Chrome at an iPhone's size, driven by real mouse and keyboard events (Chrome DevTools Protocol).
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Thrown when a step cannot be tried because something it needs is missing (not a failure of the app). */
export class Blocked extends Error {}

export const sleep = ms => new Promise(r => setTimeout(r, ms));

/** A 6-digit authenticator code (RFC 6238), made from the secret the app shows. */
export function totp(secret, at = Date.now()) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secret.replace(/=+$/, '').toUpperCase().replace(/\s/g, '')) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac('sha1', key).update(counter).digest();
  const o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

export const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export async function openBrowser({ web, api, size = [390, 844] }) {
  const port = 9340 + Math.floor(Math.random() * 50);
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'uat-'))}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  let target;
  for (let i = 0; i < 60 && !target; i++) {
    await sleep(250);
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page'); } catch { /* not up yet */ }
  }
  if (!target) { chrome.kill(); throw new Error('Chrome did not start'); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => { ws.onopen = r; });
  let n = 0; const waiting = new Map(); const problems = []; const dialogs = []; const calls = new Map(); const urls = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) waiting.get(m.id)?.(m.result);
    if (m.method === 'Network.requestWillBeSent') { urls.set(m.params.requestId, m.params.request.url); if (m.params.request.method !== 'GET' && m.params.request.method !== 'OPTIONS') calls.set(m.params.requestId, { method: m.params.request.method, url: m.params.request.url }); }
    if (m.method === 'Network.responseReceived' && calls.has(m.params.requestId)) calls.get(m.params.requestId).status = m.params.response.status;
    if (m.method === 'Network.loadingFailed' && !m.params.canceled) problems.push(`Request failed: ${urls.get(m.params.requestId) ?? '?'} (${m.params.errorText})`);
    if (process.env.UAT_DEBUG_NET && m.method === 'Network.responseReceived' && m.params.response.status >= 400) console.log('   [net]', m.params.response.status, m.params.response.url);
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 500) problems.push(`Server error ${m.params.response.status}: ${m.params.response.url}`);
    // A confirm box (such as Block) is answered Yes, and kept so a test can read what it said.
    if (m.method === 'Page.javascriptDialogOpening') { dialogs.push(m.params.message); ws.send(JSON.stringify({ id: ++n, method: 'Page.handleJavaScriptDialog', params: { accept: true } })); }
    if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description?.slice(0, 200) ?? 'exception');
  };
  const send = (method, params = {}) => new Promise(r => { waiting.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  const js = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.value;
  /** The site's own dialog (not the browser's): note what it said and press its first choice, like the browser boxes were answered Yes. */
  const answerDialog = async () => {
    const at = await js(`(()=>{const d=document.querySelector('[data-testid=alert-dialog]');if(!d)return null;const b=d.querySelector('[role=button]');if(!b)return null;const r=b.getBoundingClientRect();return {text:d.innerText,at:[r.x+r.width/2,r.y+r.height/2]}})()`);
    if (!at) return;
    dialogs.push(at.text);
    await click(at.at); await sleep(500);
  };

  const find = (label, kind, nth = -1) => js(`(()=>{const want=${JSON.stringify(label.toLowerCase())};const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0};
    const text=e=>((e.getAttribute('aria-label')||'')+'|'+(e.innerText||e.textContent||'')).toLowerCase();
    const all=[...document.querySelectorAll(${kind === 'field' ? "'input,textarea'" : "'[role=button],button,a,[aria-label],[role=link],[role=tab]'"})].filter(vis);
    const starts=all.filter(e=>${kind === 'field' ? "(e.getAttribute('aria-label')||e.placeholder||'').toLowerCase().startsWith(want)" : "text(e).split('|').some(p=>p.trim().startsWith(want))"});
    // A card starts with its icon's name in text, so fall back to words anywhere in the first lines.
    const hits=starts.length?starts:${kind === 'field' ? '[]' : "all.filter(e=>(e.innerText||'').toLowerCase().split('\\n').slice(0,3).some(l=>l.trim().startsWith(want)))"};
    const nth=${nth};const e=nth<0?hits[hits.length+nth]:hits[nth];
    if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  const click = async at => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1 }); };

  const b = {
    problems, sleep,
    close: () => { try { ws.close(); } catch { /* closed */ } chrome.kill(); },
    dialogs,
    /** Cuts the page's network (true) or restores it (false). */
    offline: async on => { await send('Network.emulateNetworkConditions', { offline: !!on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); },
    reload: async () => { await send('Page.reload'); await sleep(2500); },
    /** The last few writes the page made (POST, DELETE…) and what the server answered. */
    recentCalls: (n = 6) => [...calls.values()].slice(-n).map(c => `${c.method} ${c.url.replace(/^https?:\/\/[^/]+/, '')} → ${c.status ?? '?'}`),
    goAbsolute: async url => { await send('Page.navigate', { url }); await sleep(3500); },
    go: async path => { await send('Page.navigate', { url: web + path }); await sleep(2500); },
    path: () => js('location.pathname+location.search'),
    text: () => js('document.body.innerText'),
    eval: js,
    /** Waits for the words to be on screen. */
    see: async (words, ms = 8000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { if ((await b.text()).toLowerCase().includes(words.toLowerCase())) return; await sleep(300); }
      throw new Error(`Could not see "${words}". Screen says: ${(await b.text()).replace(/\s+/g, ' ').slice(0, 160)}`);
    },
    gone: async (words, ms = 6000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { if (!(await b.text()).toLowerCase().includes(words.toLowerCase())) return; await sleep(300); }
      throw new Error(`"${words}" is still on screen`);
    },
    tap: async (label, nth = -1) => {
      let at; for (let i = 0; i < 20 && !at; i++) { at = await find(label, 'button', nth); if (!at) await sleep(300); }
      if (!at) throw new Error(`No button "${label}"`);
      await click(at); await sleep(700);
      await answerDialog();
    },
    waitFor: async (test, what, ms = 10000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { if (await test()) return; await sleep(300); }
      throw new Error(`Timed out waiting for ${what}`);
    },
    /** Taps the first sensible control in the page's body, skipping the menus and the ones named. Types into an empty box if there is one. */
    choose: async (skip = [], used = []) => {
      const deny = JSON.stringify([...skip, ...used].map(x => x.toLowerCase()));
      const got = await js(`(()=>{const deny=${deny};const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0};
        const inNav=e=>e.closest('[role=banner],[role=contentinfo],[role=navigation]');
        const box=[...document.querySelectorAll('input,textarea')].find(e=>vis(e)&&!inNav(e)&&!e.value&&!/say something|search/i.test((e.placeholder||'')+(e.getAttribute('aria-label')||'')));
        if(box){box.scrollIntoView({block:'center'});const r=box.getBoundingClientRect();return {kind:'box',at:[r.x+r.width/2,r.y+r.height/2],label:'(text box)'}}
        const els=[...document.querySelectorAll('[role=button],button')].filter(e=>vis(e)&&!inNav(e)&&e.getAttribute('aria-disabled')!=='true');
        for(const e of els){const l=((e.getAttribute('aria-label')||e.innerText||'').split('\n')[0]).trim().toLowerCase();if(!l)continue;if(deny.some(d=>l.startsWith(d)))continue;
          e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {kind:'button',at:[r.x+r.width/2,r.y+r.height/2],label:l}}
        return null})()`);
      if (!got) return null;
      await click(got.at);
      if (got.kind === 'box') await send('Input.insertText', { text: 'uat answer' });
      await sleep(500);
      return got.label;
    },
    /** The title of the first card on the page that has a "players" line (a game format). */
    firstCard: async () => js(`(()=>{const e=[...document.querySelectorAll('[role=button]')].find(e=>/players\\./.test(e.innerText||''));return e?(e.innerText.split('\\n').map(x=>x.trim()).filter(x=>x&&!/^[a-z_]+$/.test(x))[0]||null):null})()`),
    /** Types into the field whose placeholder starts with these words. */
    typeAt: async (placeholder, text) => b.type(placeholder, text),
    /** Pictures on the page that finished loading with nothing to show. */
    brokenImages: async () => { await sleep(1500); return js(`[...document.images].filter(i=>i.complete&&i.naturalWidth===0).length`); },
    /** For each "Right answer" question on the page, taps the first answer under it. */
    pickAnswers: async () => {
      let n = 0;
      for (let i = 0; i < 40; i++) {
        const at = await js(`(()=>{const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0};
          const labels=[...document.querySelectorAll('div,span')].filter(e=>e.children.length===0&&/^right answer/i.test((e.innerText||'').trim()));
          const e=labels[${i}];if(!e)return null;
          const btn=[...document.querySelectorAll('[role=button]')].find(x=>vis(x)&&(e.compareDocumentPosition(x)&4));
          if(!btn)return 'none';btn.scrollIntoView({block:'center'});const r=btn.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
        if (!at) break; if (at === 'none') continue;
        await click(at); await sleep(150); n++;
      }
      return n;
    },
    /** Types into every empty text box on the page, one after another. Returns how many. */
    fillAll: async word => {
      let n = 0;
      for (let i = 0; i < 80; i++) {
        const at = await js(`(()=>{const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0};
          const e=[...document.querySelectorAll('input,textarea')].find(e=>vis(e)&&!e.value&&!e.closest('[role=banner],[role=contentinfo]')&&e.type!=='file');
          if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
        if (!at) break;
        await click(at); await send('Input.insertText', { text: `${word} ${++n}` }); await sleep(120);
      }
      return n;
    },
    /** Taps words inside a sentence, such as the link in "New to Immerzap? Create an account". */
    /** Taps the nth button whose whole text is exactly this (a "No" that is not "Nobody"). */
    tapExact: async (label, nth = 0) => {
      const at = await js(`(()=>{const want=${JSON.stringify(label.toLowerCase())};const els=[...document.querySelectorAll('[role=button],button')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&(e.innerText||'').trim().toLowerCase()===want});const e=${nth}<0?els[els.length+(${nth})]:els[${nth}];if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
      if (!at) throw new Error(`No button exactly "${label}" (#${nth})`);
      await click(at); await sleep(700);
    },
    tapWords: async words => {
      const at = await js(`(()=>{const want=${JSON.stringify(words.toLowerCase())};const els=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(e.innerText||'').trim().toLowerCase()===want});
        const e=els[els.length-1];if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
      if (!at) throw new Error(`No words "${words}"`);
      await click(at); await sleep(700);
    },
    type: async (label, text) => {
      let at; for (let i = 0; i < 20 && !at; i++) { at = await find(label, 'field'); if (!at) await sleep(300); }
      if (!at) throw new Error(`No field "${label}"`);
      await click(at);
      await js('document.activeElement && document.activeElement.select && document.activeElement.select()');
      await send('Input.insertText', { text }); await sleep(250);
    },
    /** Fills Stripe Checkout by field name (cardNumber, cardExpiry, cardCvc, billingName, billingPostalCode, email). */
    fillStripe: async v => {
      const map = { cardNumber: v.card, cardExpiry: v.expiry, cardCvc: v.cvc, billingName: v.name, email: v.email, billingPostalCode: v.postal };
      await sleep(1500);
      for (const [name, text] of Object.entries(map)) {
        const at = await js(`(()=>{const e=document.querySelector('[name="${name}"],#${name}');if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return r.width>0?[r.x+r.width/2,r.y+r.height/2]:null})()`);
        if (!at) continue;
        await click(at); await send('Input.insertText', { text }); await sleep(250);
      }
    },
    /** Stripe lists payment methods first (Apple Pay, Link, Card…); the card fields appear after Card is chosen. */
    clickStripeCard: async () => {
      await sleep(2000);
      // Strategies, in order: Stripe's own test ids, the radio input, then any row that starts with "Card".
      const spots = `(()=>{const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0};const pt=e=>{e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]};
        const out=[];const q=s=>[...document.querySelectorAll(s)].filter(vis);
        q('[data-testid="card-accordion-item-button"],[data-testid="card-accordion-item"]').forEach(e=>out.push(pt(e)));
        q('input[type=radio][value="card"],input[type=radio][id*="card" i]').forEach(e=>out.push(pt(e)));
        q('button,[role=radio],[role=tab],label,div').filter(e=>/^card(\s|$)/i.test((e.innerText||'').trim())&&(e.innerText||'').trim().length<40).slice(-2).forEach(e=>out.push(pt(e)));
        q('input[type=radio]').slice(0,6).forEach(e=>out.push(pt(e)));
        return out})()`;
      const have = () => js(`!!document.querySelector('[name="cardNumber"]')`);
      if (await have()) return;
      const all = (await js(spots)) ?? [];
      for (const at of all.slice(0, 8)) { await click(at); await sleep(1200); if (await have()) return; }
      throw new Error('The Card option on the Stripe page did not open the card fields');
    },
    submitStripe: async () => {
      const at = await js(`(()=>{const e=document.querySelector('[data-testid="hosted-payment-submit-button"]')||[...document.querySelectorAll('button')].find(x=>/pay|subscribe/i.test(x.innerText));if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
      if (!at) throw new Error('No pay button on the Stripe page');
      await click(at); await sleep(1500);
    },
    shot: async file => { writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); },
    setSession: async s => { await js(`localStorage.setItem('immerzap_session',${JSON.stringify(JSON.stringify(s))})`); },
    clearStorage: async () => { await js('localStorage.clear()'); },
  };
  return b;
}

/** Calls the API the way a script would: for setting a scene up and for checking what the app did. */
export function apiClient(base) {
  const call = async (path, { body, token, method } = {}) => {
    const r = await fetch(base + path, {
      method: method ?? (body ? 'POST' : 'GET'),
      headers: { 'Content-Type': 'application/json', 'X-Device-Id': 'uat-device', 'X-App-Platform': 'web', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body && JSON.stringify(body),
    });
    const t = await r.text();
    let data; try { data = t ? JSON.parse(t) : undefined; } catch { data = t; }
    return { status: r.status, ok: r.ok, data };
  };
  return {
    call,
    /** QA's test controls (admin key in UAT_ADMIN_KEY). */
    admin: async (path, body) => {
      const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-key': process.env.UAT_ADMIN_KEY ?? '' }, body: JSON.stringify(body) });
      return { status: r.status, ok: r.ok };
    },
    /** A fresh adult account. */
    async newUser(name = 'UAT Tester', dob = '1990-01-01') {
      const email = `uat.${Date.now()}.${Math.floor(Math.random() * 1e4)}@example.com`;
      const password = 'Correct-horse-battery-9';
      const r = await call('/auth/signup', { body: { displayName: name, email, password, dob } });
      if (!r.ok) throw new Error(`Sign-up failed: ${r.status} ${JSON.stringify(r.data).slice(0, 120)}`);
      return { email, password, token: r.data.token, session: { token: r.data.token, userToken: r.data.userToken, user: r.data.user }, userId: r.data.user.userId };
    },
    /** Balance and the ledger rows that explain it. */
    async points(token) {
      const [p, h] = [await call('/points', { token }), await call('/points/history', { token })];
      return { balance: p.data?.points ?? 0, rows: h.data?.items ?? [], overview: p.data };
    },
    /** The last code sent to an address (the local API keeps them; QA needs a real inbox, so those scenarios skip there). */
    lastCode: async target => {
      // QA: its test control lists the last messages sent (needs UAT_ADMIN_KEY). Locally the API keeps them.
      if (process.env.UAT_ADMIN_KEY) {
        const r = await fetch(`${base}/qa/messages?to=${encodeURIComponent(target)}`, { headers: { 'x-admin-key': process.env.UAT_ADMIN_KEY } });
        const d = await r.json().catch(() => ({}));
        const m = Array.isArray(d) ? d[0] : d.items?.[0] ?? d.messages?.[0] ?? d;
        return m?.code ?? m?.payload?.code ?? String(JSON.stringify(m)).match(/\b\d{6}\b/)?.[0];
      }
      return (await call(`/__test/code?target=${encodeURIComponent(target)}`)).data?.code;
    },
  };
}

export function stamp() { return new Date().toISOString().slice(0, 10); }
export function ensure(dir) { mkdirSync(dir, { recursive: true }); return dir; }
