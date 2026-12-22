// npm run uat                       every scenario against the local API
// npm run uat -- --only B1,F1       some scenarios (or a whole area: --only B)
// npm run uat -- --rebuild          build the web app again first
// UAT_API=qa UAT_QA_URL=https://… npm run uat    against QA instead. Set UAT_ADMIN_KEY too to read sent codes from QA's /qa/messages (else those scenarios are skipped).
// Output: store-assets/uat/<date>/ (a picture per step) and docs/UAT_RESULTS.md (the table). Exit code 1 if anything failed.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiClient, Blocked, ensure, openBrowser, sleep, stamp } from './lib.mjs';
import a from './scenarios/a.mjs';
import b from './scenarios/b.mjs';
import f from './scenarios/f.mjs';
import g from './scenarios/g.mjs';
import i from './scenarios/i.mjs';
import e from './scenarios/e.mjs';
import y from './scenarios/y.mjs';
import k from './scenarios/k.mjs';
import c from './scenarios/c.mjs';
import j from './scenarios/j.mjs';
import l from './scenarios/l.mjs';
import h from './scenarios/h.mjs';
import d2 from './scenarios/d2.mjs';
import m from './scenarios/m.mjs';
import ab from './scenarios/ab.mjs';
import ac from './scenarios/ac.mjs';
import n from './scenarios/n.mjs';
import { build as buildD } from './scenarios/d.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const flag = n => args.includes(n);
const only = (args.includes('--only') ? args[args.indexOf('--only') + 1] ?? '' : '').split(',').filter(Boolean).map(x => x.toUpperCase());
const QA = process.env.UAT_API === 'qa';
const API = QA ? process.env.UAT_QA_URL : 'http://127.0.0.1:8787';
const WEB_PORT = QA ? 8813 : 8814; // a QA run and a local run can go at the same time
const WEB = `http://127.0.0.1:${WEB_PORT}`;
const DIST = join(ROOT, QA ? 'dist-uat-qa' : 'dist-uat');
if (QA && !API) { console.error('Set UAT_QA_URL to the QA API address.'); process.exit(2); }

const started = [];
const up = async url => { try { return (await fetch(url, { signal: AbortSignal.timeout(2000) })).ok; } catch { return false; } };
const run = (cmd, argv, opts = {}) => new Promise((ok, no) => {
  const p = spawn(cmd, argv, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
  let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.on('close', c => (c === 0 ? ok(out) : no(new Error(out.slice(-1500)))));
});
const cleanup = () => { for (const p of started) p.kill(); };
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(130); });

async function prepare() {
  if (!QA && !(await up(`${API}/app/layout`))) {
    const dir = process.env.IMMERZAP_API_DIR ?? join(ROOT, '../immerzap-api');
    const py = join(dir, '.venv/bin/python');
    if (!existsSync(py)) throw new Error(`Need ${py}`);
    console.log('Starting the local API…');
    started.push(spawn(py, ['e2e/local_api.py'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, IMMERZAP_API_DIR: dir } }));
    for (let i = 0; i < 180 && !(await up(`${API}/app/layout`)); i++) await sleep(1000);
    if (!(await up(`${API}/app/layout`))) throw new Error('The local API did not start');
  }
  // A build keeps the API address it was made with. Reusing one made for another address sends every request to the wrong server.
  // The stamp holds the address and the newest change to the app's own files, so edits to app/ or src/ cause a rebuild.
  const newest = dir => readdirSync(dir, { withFileTypes: true }).reduce((m, e) => Math.max(m, e.isDirectory() ? newest(join(dir, e.name)) : statSync(join(dir, e.name)).mtimeMs), 0);
  const want = `${API}|${Math.floor(Math.max(newest(join(ROOT, 'app')), newest(join(ROOT, 'src'))))}`;
  const stamp = join(DIST, '.uat-api');
  const builtFor = existsSync(stamp) ? readFileSync(stamp, 'utf8').trim() : '';
  const build = async clear => {
    console.log(`Building the web app for ${API} (a few minutes)…`);
    await run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', DIST, ...(clear ? ['--clear'] : [])], { env: { ...process.env, SHOTS_API_URL: API, CI: '1' } });
  };
  const embedded = () => {
    const dir = join(DIST, '_expo/static/js/web');
    if (!existsSync(dir)) return '';
    return readdirSync(dir).filter(f => f.endsWith('.js')).map(f => readFileSync(join(dir, f), 'utf8').match(/apiBaseUrl\\?":\\?"([^"\\]+)/)?.[1]).find(Boolean) ?? '';
  };
  if (flag('--rebuild') || !existsSync(join(DIST, 'index.html')) || builtFor !== want) await build(false);
  if (embedded() !== API) await build(true); // the build cache kept an old address: start clean
  if (embedded() !== API) throw new Error(`The web build points at "${embedded()}", not ${API}`);
  writeFileSync(stamp, want);
  if (!(await up(WEB))) {
    started.push(spawn('node', ['scripts/web/serve.mjs', DIST, String(WEB_PORT)], { cwd: ROOT, stdio: 'ignore' }));
    for (let i = 0; i < 30 && !(await up(WEB)); i++) await sleep(300);
  }
}

await prepare();
const api = apiClient(API);
const all = [...a, ...b, ...c, ...j, ...l, ...h, ...d2, ...m, ...ab, ...ac, ...n, ...e, ...y, ...k, ...f, ...g, ...i, ...(await buildD(api))];
const chosen = all.filter(s => !only.length || only.includes(s.id.toUpperCase()) || only.includes(s.id[0]) || only.includes(s.id.split('-')[0]));
if (!chosen.length) { console.error(`No scenario matches ${only.join(',')}. Known: ${all.map(s => s.id).join(' ')}`); process.exit(2); }

const day = stamp();
const shots = ensure(join(ROOT, 'store-assets/uat', day));
const rows = [];

for (const s of chosen) {
  console.log(`\n${s.id}  ${s.title}`);
  if ((s.local && QA && !process.env.UAT_ADMIN_KEY) || (s.qaOnly && !QA)) {
    const why = s.qaOnly ? 'Needs QA (Stripe test mode)' : 'Needs the local API (reads kept messages)';
    rows.push({ id: s.id, title: s.title, step: '(whole scenario)', result: 'skipped', shot: '', note: why });
    console.log(`   skipped: ${why}`); continue;
  }
  const browser = await openBrowser({ web: WEB, api: API });
  let n = 0; let failed = false; const others = [];
  let watched = null; // { token, offset, last } a user whose points are checked after every step
  const t = {
    b: browser, api,
    /** A second person on a second browser, for scenarios with two humans. */
    async second() { const o = await openBrowser({ web: WEB, api: API }); others.push(o); return o; },
    /** From now on every step checks that the balance equals what the ledger explains. */
    async watch(user) {
      const p = await api.points(user.token);
      watched = { token: user.token, offset: p.balance - p.rows.reduce((a, r) => a + r.points, 0), last: p.balance };
    },
    async step(name, fn) {
      if (failed) { rows.push({ id: s.id, title: s.title, step: name, result: 'not run', shot: '' }); return; }
      n++; const file = `${s.id}-${String(n).padStart(2, '0')}.png`;
      let result = 'pass'; let note = '';
      try { await fn(); } catch (e) { result = e instanceof Blocked ? 'BLOCKED' : 'FAIL'; note = String(e.message ?? e).replace(/\s+/g, ' ').slice(0, 220); failed = true; }
      if (result === 'FAIL' && browser.problems.length) note = `${note} Network: ${browser.problems.slice(-2).join(' | ')}`.trim().slice(0, 420);
      if (watched) {
        // Balance before and after, and the ledger must explain the difference.
        const p = await api.points(watched.token);
        const explained = p.rows.reduce((a, r) => a + r.points, 0) + watched.offset;
        const moved = p.balance !== watched.last ? ` [points ${watched.last} → ${p.balance}]` : '';
        if (p.balance !== explained) { result = 'FAIL'; note = `${note} Balance ${p.balance} but the ledger explains ${explained}.`.trim(); failed = true; }
        note = `${note}${moved}`.trim();
        watched.last = p.balance;
      }
      await browser.shot(join(shots, file)).catch(() => undefined);
      rows.push({ id: s.id, title: s.title, step: name, result, shot: file, note });
      console.log(`   ${result === 'pass' ? '✓' : result === 'BLOCKED' ? '⊘' : '✗'} ${name}${note ? `\n       ${note}` : ''}`);
    },
  };
  try { await s.run(t); } catch (e) {
    rows.push({ id: s.id, title: s.title, step: 'Setting up', result: 'FAIL', shot: '', note: String(e.message ?? e).slice(0, 220) });
    console.log(`   ✗ Setting up\n       ${e.message}`);
  }
  if (browser.problems.length) rows.push({ id: s.id, title: s.title, step: 'Page errors', result: 'note', shot: '', note: browser.problems.slice(0, 3).join(' | ') });
  browser.close(); others.forEach(o => o.close());
}

const count = r => rows.filter(x => x.result === r).length;
const md = [
  '# UAT results', '',
  `Run: ${new Date().toISOString()} · API: ${QA ? 'QA' : 'local (in-memory)'} · Browser: Chrome at iPhone size (390×844)`, '',
  `**${count('pass')} passed · ${count('FAIL')} failed · ${count('BLOCKED')} blocked · ${count('skipped')} skipped · ${count('not run')} not run**`, '',
  '| Scenario | Step | Result | Screenshot |', '|---|---|---|---|',
  ...rows.map(r => `| ${r.id} ${r.title} | ${r.step}${r.note ? ` — ${r.note.replace(/\|/g, '/')}` : ''} | ${r.result} | ${r.shot ? `[${r.shot}](../store-assets/uat/${day}/${r.shot})` : ''} |`),
  '',
].join('\n');
ensure(join(ROOT, 'docs'));
writeFileSync(join(ROOT, 'docs/UAT_RESULTS.md'), md);
console.log(`\n${count('pass')} passed, ${count('FAIL')} failed, ${count('BLOCKED')} blocked, ${count('skipped')} skipped. Table: docs/UAT_RESULTS.md · pictures: store-assets/uat/${day}/`);
process.exit(count('FAIL') ? 1 : 0);
