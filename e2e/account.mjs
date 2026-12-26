// Signs in, syncs and signs out in a real browser, against a stand-in for Supabase: npm run e2e:account
// The stand-in follows supabase/migrations; supabase/test.sql checks the real script. SHOTS=folder saves screenshots.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 4181, API = 4182, URL_ = `http://localhost:${PORT}/`;
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

// ---- the stand-in ----
const people = ['ann@example.com', 'ben@example.com', 'eve@example.com'], allowed = new Set(people);
const saved = new Map(); // user id -> { generation, seq, rows }
let down = false, expired = false;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const session = (email) => {
  const exp = Math.floor(Date.now() / 1000) + 3600, user = { id: `id-${email.split('@')[0]}`, aud: 'authenticated', email, app_metadata: {}, user_metadata: {}, created_at: '2027-01-01' };
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, email, exp })}.x`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: email, user };
};
const api = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${API}`);
  const send = (code, body) => { res.writeHead(code, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' }); res.end(body === undefined ? '' : JSON.stringify(body)); };
  if (req.method === 'OPTIONS') return send(200);
  let text = ''; for await (const c of req) text += c;
  const body = text ? JSON.parse(text) : {};
  if (down) return send(503, { message: 'down' });
  if (url.searchParams.get('grant_type') === 'password') return body.password === 'right' && people.includes(body.email) ? send(200, session(body.email)) : send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
  if (url.pathname === '/auth/v1/token') return expired ? send(400, { error_code: 'refresh_token_not_found', msg: 'gone' }) : send(200, session(body.refresh_token));
  if (url.pathname === '/auth/v1/logout') { assert.equal(url.searchParams.get('scope'), 'local'); return send(204); }
  const token = (req.headers.authorization ?? '').split('.')[1];
  let who; try { who = JSON.parse(Buffer.from(token, 'base64url').toString()); } catch { return send(401, { code: '42501', message: 'permission denied' }); }
  const ok = allowed.has(who.email), fn = url.pathname.split('/').at(-1);
  if (fn === 'ed_is_allowed') return send(200, ok);
  if (!ok) return send(403, { code: '42501', message: 'This app is private' });
  if (!saved.has(who.sub)) saved.set(who.sub, { generation: 0, seq: 0, rows: new Map() });
  const s = saved.get(who.sub), all = [...s.rows.values()], top = Math.max(0, ...all.map((r) => r.seq));
  if (fn === 'ed_pull') return send(200, { generation: s.generation, rows: all.filter((r) => r.seq > body.after_seq).sort((a, b) => a.seq - b.seq).slice(0, 500) });
  if (fn === 'ed_push_rows') {
    if (s.generation !== body.on_generation || top > body.last_seq) return send(200, { behind: true });
    for (const r of body.rows) s.rows.set(`${r.tbl}|${r.key}`, { ...r, seq: ++s.seq });
    return send(200, { behind: false, seq: Math.max(s.seq, body.last_seq) });
  }
  if (fn === 'ed_start_generation') { s.rows.clear(); return send(200, ++s.generation); }
  send(404, { message: fn });
}).listen(API);

const env = { ...process.env, VITE_SUPABASE_URL: `http://localhost:${API}`, VITE_SUPABASE_KEY: 'public' };
const run = (args) => new Promise((ok, no) => { spawn('npx', args, { env, stdio: 'ignore' }).on('exit', (c) => (c ? no(new Error(args.join(' '))) : ok())); });
await run(['vite', 'build', '--outDir', 'dist-e2e-account']);
const server = spawn('npx', ['vite', 'preview', '--outDir', 'dist-e2e-account', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
const browser = await chromium.launch();
const problems = [];
let step = 'start';
async function open(size = { width: 390, height: 844 }) {
  const context = await browser.newContext({ viewport: size, reducedMotion: 'reduce', deviceScaleFactor: Number(process.env.SCALE ?? 1) });
  const page = await context.newPage(); page.setDefaultTimeout(6000);
  page.on('pageerror', (e) => problems.push(`${step}: ${e.message}`));
  return { context, page };
}
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const button = (page, name) => page.getByRole('button', { name, exact: true });
const signIn = async (page, email, password = 'right') => { await page.getByLabel('Email').fill(email); await page.getByLabel('Password').fill(password); await page.keyboard.press('Enter'); };
const settings = async (page) => { await page.goto(`${URL_}settings`); await page.getByRole('heading', { name: 'Settings' }).waitFor(); };
const pace = async (page) => page.getByLabel('New items a day').inputValue();
const until = async (what, f) => { for (let i = 0; i < 60; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 100)); } throw new Error(`Never happened: ${what}`); };
/** Opening the app again syncs. */
const syncs = async (page) => { await settings(page); await page.getByText('Synced just now').waitFor(); };

try {
  for (let i = 0; ; i++) { try { if ((await fetch(URL_)).ok) break; } catch { /* not up yet */ } if (i > 50) throw new Error('The preview server did not start'); await new Promise((r) => setTimeout(r, 200)); }

  step = 'nothing opens before signing in';
  const phone = await open();
  await phone.page.goto(`${URL_}settings`); await button(phone.page, 'Sign in').waitFor();
  assert.equal(await phone.page.locator('.ui-nav').count(), 0); await shot(phone.page, '60-sign-in');

  step = 'accounts that cannot get in';
  await signIn(phone.page, 'ann@example.com', 'wrong'); await phone.page.getByText('Wrong email or password').waitFor(); await shot(phone.page, '61-wrong');
  await signIn(phone.page, 'stranger@example.com'); await phone.page.getByText('Wrong email or password').waitFor();
  down = true; await signIn(phone.page, 'ann@example.com'); await phone.page.getByText('Could not sign in').waitFor(); down = false;
  allowed.delete('eve@example.com');
  await signIn(phone.page, 'eve@example.com'); await phone.page.getByText('This app is private').waitFor(); await shot(phone.page, '61-private');
  assert.deepEqual(await phone.page.evaluate(() => Object.keys(localStorage).filter((k) => /auth$|owner/.test(k))), [], 'signed out again');
  await button(phone.page, 'Use another account').click();

  step = 'signing in';
  await signIn(phone.page, 'ann@example.com'); await phone.page.getByRole('heading', { name: 'Settings' }).waitFor(); await phone.page.goto(URL_); await phone.page.getByText('Already know some of this?').waitFor();
  await settings(phone.page); await phone.page.getByText('ann@example.com').waitFor(); await phone.page.getByText('Synced just now').waitFor(); await shot(phone.page, '62-settings');

  step = 'a change reaches another device by itself';
  await phone.page.getByLabel('New items a day').selectOption('20');
  await phone.page.waitForTimeout(10_500);
  await until('the change is sent', () => saved.get('id-ann')?.rows.has('settings|me'));
  const pc = await open({ width: 1280, height: 860 });
  await pc.page.goto(URL_); await shot(pc.page, '63-sign-in-pc'); await signIn(pc.page, 'ann@example.com'); await pc.page.getByText('Next lesson').waitFor();
  await settings(pc.page); assert.equal(await pace(pc.page), '20'); await pc.page.getByText('Synced just now').waitFor(); await shot(pc.page, '64-settings-pc');

  step = 'offline changes are sent later';
  await phone.page.evaluate(() => navigator.serviceWorker.ready); await phone.page.reload(); await phone.page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await phone.context.setOffline(true);
  await settings(phone.page); await phone.page.getByText('Can\'t sync right now').waitFor(); await shot(phone.page, '65-offline');
  await phone.page.getByLabel('New items a day').selectOption('5');
  await phone.context.setOffline(false); await syncs(phone.page); await syncs(pc.page); await until('the computer has it', async () => (await pace(pc.page)) === '5');

  step = 'the server is down';
  down = true; await settings(phone.page); await phone.page.getByText('Can\'t sync right now').waitFor(); down = false;

  step = 'an expired sign-in only pauses sync';
  await phone.page.evaluate(() => { const s = JSON.parse(localStorage['english-dojo-auth']); s.expires_at = 1; localStorage['english-dojo-auth'] = JSON.stringify(s); });
  expired = true; await phone.page.goto(URL_); await phone.page.getByText('Sign in to sync').waitFor(); await phone.page.getByText('Next lesson').waitFor(); await shot(phone.page, '66-expired');
  await button(phone.page, 'Sign in').click(); await shot(phone.page, '67-again'); await button(phone.page, 'Not now').click(); await phone.page.getByText('Next lesson').waitFor(); await phone.page.getByText('Sign in to sync').waitFor();
  await button(phone.page, 'Sign in').click(); assert.equal(await phone.page.getByLabel('Email').inputValue(), 'ann@example.com');
  expired = false; await signIn(phone.page, 'ann@example.com'); await phone.page.getByText('Next lesson').waitFor(); await syncs(phone.page);

  step = 'a second person on the same device';
  await button(phone.page, 'Sign out').click(); await signIn(phone.page, 'ben@example.com'); await phone.page.getByText('Already know some of this?').waitFor();
  await settings(phone.page); assert.equal(await pace(phone.page), '10', 'Ben starts fresh'); await phone.page.getByText('ben@example.com').waitFor();
  await button(phone.page, 'Sign out').click(); await signIn(phone.page, 'ann@example.com'); await phone.page.getByText('Next lesson').waitFor(); await settings(phone.page); assert.equal(await pace(phone.page), '5');
  assert(!saved.get('id-ben')?.rows.size, 'nothing of Ann went to Ben');

  step = 'removed from the list';
  allowed.delete('ann@example.com'); await phone.page.goto(URL_); await phone.page.getByText('This app is private').waitFor();
  await phone.page.reload(); await button(phone.page, 'Sign in').waitFor();

  step = 'names';
  const keys = await phone.page.evaluate(async () => [...await caches.keys(), ...Object.keys(localStorage), ...(await indexedDB.databases()).map((d) => d.name)].filter((k) => !k.startsWith('english-dojo') && k !== '__dbnames'));
  assert.deepEqual(keys, []);
  assert.deepEqual(problems, []);
  console.log('Signing in and sync work.');
} catch (e) {
  console.error(`Failed at: ${step}\n${e.message}\n${problems.join('\n')}`);
  for (const [i, p] of browser.contexts().flatMap((c) => c.pages()).entries()) { await p.screenshot({ path: `/tmp/e2e-account-${i}.png` }).catch(() => {}); console.error(p.url()); }
  process.exitCode = 1;
} finally {
  await browser.close(); api.close(); api.closeAllConnections();
  try { process.kill(-server.pid); } catch { /* already gone */ }
}
