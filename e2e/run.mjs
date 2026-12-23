// Walks through the built app in a real browser: npm run e2e
// Needs Playwright with Chromium on this computer. SHOTS=folder also saves screenshots.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 4179, BASE = process.env.BASE_PATH ?? '/', URL_ = `http://localhost:${PORT}${BASE}`;
const SHOTS = process.env.SHOTS, SCALE = Number(process.env.SCALE ?? 1);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const levels = JSON.parse(readFileSync('dist-e2e/content/manifest.json', 'utf8')).levels.map((l) => JSON.parse(readFileSync(`dist-e2e/content/${l.file}`, 'utf8')));
const items = levels.flatMap((l) => l.items), sentences = levels.flatMap((l) => l.sentences);
const clean = (s) => s.replace(/\u00a0/g, ' ').replace(/\(missing part\)/g, '').replace(/\s+/g, ' ').trim();

const server = spawn('npx', ['vite', 'preview', '--outDir', 'dist-e2e', '--base', BASE, '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
const browser = await chromium.launch();
const problems = [];
let step = 'start';

async function open(size, more = {}) {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: SCALE, reducedMotion: SHOTS ? undefined : 'reduce', ...more });
  await context.clock.install({ time: new Date(2027, 0, 4, 19, 0) });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror', (e) => problems.push(`${step}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !context.offlineNow) problems.push(`${step}: ${m.text()}`); });
  return { context, page };
}
const shot = async (page, name, full = false) => { if (SHOTS) { await page.clock.runFor(1200); await new Promise((r) => setTimeout(r, 450)); await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full }); } };
const button = (page, name) => page.getByRole('button', { name, exact: true });

/** Works out the right answer from the lesson files, as the learner sees the question. */
async function answerOf(page) {
  const task = clean(await page.locator('.ed-question h1').innerText());
  const prompt = page.locator('.ed-prompt');
  if (task.endsWith('meaning') && task.startsWith('Choose')) { const w = clean(await prompt.locator('p').first().innerText()); return items.find((i) => i.headword === w).meaning; }
  if (task === 'Choose the word' || task.includes('for this meaning')) { const m = clean(await prompt.locator('p').first().innerText()); const i = items.find((x) => x.meaning === m); return i.headword ?? i.phrase; }
  if (task === 'Put the words in order') {
    const tiles = (await page.locator('.ed-order-from .ed-tile').allInnerTexts()).sort().join(' ');
    return sentences.find((s) => s.text.split(' ').sort().join(' ') === tiles).text;
  }
  const [before, after] = await prompt.locator('p').first().evaluate((p) => [p.firstChild.nodeType === 3 ? p.firstChild.data : '', p.lastChild.nodeType === 3 ? p.lastChild.data : '']);
  const cue = await prompt.locator('.ed-cue').innerText().catch(() => '');
  for (const s of sentences) for (const b of s.blanks) if (s.text === before + b.answer + after && (b.cue === cue || !cue)) return b.answer;
  const c = items.find((i) => i.kind === 'collocation' && i.phrase === clean(`${before} ${i.gap} ${after}`));
  if (c) return c.gap;
  throw new Error(`No answer found for "${task}": ${before} ___ ${after}`);
}
/** Answers one question. Returns its task. */
async function answer(page, { wrong = false, keyboard = false } = {}) {
  const right = await answerOf(page);
  const task = clean(await page.locator('.ed-question h1').innerText());
  if (task.startsWith('Choose')) {
    const options = await page.locator('.ui-choice > span').allInnerTexts();
    const i = wrong ? options.findIndex((o) => o !== right) : options.indexOf(right);
    assert(i >= 0, `"${right}" is not among ${options}`);
    if (keyboard) await page.keyboard.press(String(i + 1)); else await page.locator('.ui-choice').nth(i).click();
  } else if (task === 'Put the words in order') {
    for (const w of wrong ? right.split(' ').reverse() : right.split(' ')) await page.locator('.ed-order-from .ed-tile:not([disabled])').filter({ hasText: new RegExp(`^${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).first().click();
  } else await page.locator('.ed-answer').fill(wrong ? 'zzz' : right);
  if (keyboard) await page.keyboard.press('Enter'); else await button(page, 'Check').click();
  await page.locator('.ed-sheet-head b', { hasText: wrong ? 'Not quite' : 'Right' }).waitFor();
  return task;
}
async function next(page, keyboard) { if (keyboard) await page.keyboard.press('Enter'); else await button(page, 'Continue').click(); }
/** Runs a session to its end. `misses` are the numbers of the questions to get wrong. */
async function play(page, { misses = [], keyboard = false, prefix } = {}) {
  let n = 0;
  const seen = new Set();
  while (await page.locator('.ed-question').count()) {
    const task = await answer(page, { wrong: misses.includes(n), keyboard });
    if (prefix && (!seen.has(task) || misses.includes(n))) { seen.add(task); await shot(page, `${prefix}-${n}-${task.toLowerCase().replaceAll(' ', '-')}`); }
    n++;
    await next(page, keyboard);
    await page.waitForFunction((k) => !document.querySelector('.ed-sheet') || document.querySelector('.ed-done') || k < 0, n);
    assert(n < 60, 'The session does not end');
  }
  return n;
}
async function lesson(page, id, o = {}) {
  await page.goto(`${URL_}lesson/${id}`);
  await page.locator('.ed-study, .ed-question, .ed-done').first().waitFor();
  if (await button(page, 'Learn more anyway').count()) await button(page, 'Learn more anyway').click();
  await page.locator('.ed-study, .ed-question').first().waitFor();
  while (await page.locator('.ed-study').count()) { if (o.keyboard) { await page.keyboard.press('Tab'); await button(page, 'Continue').focus(); await page.keyboard.press('Enter'); } else await button(page, 'Continue').click(); }
  return play(page, o);
}
const nextDay = async (page, days = 1) => { const t = await page.evaluate(() => Date.now()); await page.context().clock.setSystemTime(t + days * 86_400_000); };
const text = (page) => page.locator('body').innerText();

try {
  for (let i = 0; ; i++) { try { if ((await fetch(URL_)).ok) break; } catch { /* not up yet */ } if (i > 50) throw new Error('The preview server did not start'); await new Promise((r) => setTimeout(r, 200)); }

  step = 'first use';
  const { context, page } = await open({ width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  await page.goto(URL_);
  await page.getByText('Already know some of this?').waitFor();
  await shot(page, '01-home-first');
  await page.goto(`${URL_}review`); await page.getByText('Nothing to review yet').waitFor();
  await page.goto(`${URL_}lesson/b1-friends-and-family-l2`); await page.getByText('This lesson is not open yet').waitFor();

  step = 'leaving a lesson asks first';
  await page.goto(`${URL_}learn`); await shot(page, '02-learn-first', true);
  await page.getByRole('link', { name: 'Start' }).click();
  await shot(page, '03-study-grammar', true);
  await button(page, 'Continue').click();
  await button(page, 'Leave the lesson').click();
  await page.getByText('Leave the lesson?').waitFor(); await shot(page, '04-leave');
  await button(page, 'Keep going').click();
  await page.goBack(); await page.getByText('Leave the lesson?').waitFor();
  await button(page, 'Leave').click(); await page.getByRole('heading', { name: 'Learn' }).waitFor();

  step = 'a lesson by keyboard, with one miss';
  const asked = await lesson(page, 'b1-friends-and-family-l1', { keyboard: true, misses: [1], prefix: '05-lesson' });
  assert.equal(asked, 13, 'the missed question comes back once');
  assert.match(await text(page), /11 of 12 right/); assert.match(await text(page), /\+10 XP/);
  await shot(page, '06-lesson-done');
  step = 'a second lesson'; await lesson(page, 'b1-friends-and-family-l2', { prefix: '07-lesson' });
  assert.match(await text(page), /All right first time/); assert.match(await text(page), /Daily goal reached/);
  await shot(page, '08-lesson-done');

  step = 'reviews the next day';
  await nextDay(page); await page.goto(URL_);
  await page.getByText('reviews due today').waitFor(); await shot(page, '09-home', true);
  assert.match(await page.locator('.ed-due').innerText(), /8\s*reviews due today/);
  await page.goto(`${URL_}review`); await shot(page, '10-review', true);
  await page.getByRole('link', { name: 'Start review' }).click(); await page.locator('.ed-question').waitFor();
  await answer(page); assert.match(await page.locator('.ed-sheet').innerText(), /\+100 points[\s\S]*Learning[\s\S]*Familiar/);
  await button(page, 'Good').click(); await page.locator('.ed-rates [aria-pressed=true]').waitFor(); await shot(page, '11-review-right');
  await next(page);
  await answer(page, { wrong: true }); await shot(page, '12-review-wrong'); await next(page);
  await play(page);
  await page.getByText('7 of 8 right').waitFor(); await shot(page, '13-review-done', true);

  step = 'typing: retry and dispute';
  await nextDay(page); await page.goto(`${URL_}review/session`); await page.locator('.ed-question').waitFor();
  let checked = 0;
  while (await page.locator('.ed-question').count()) {
    if (checked < 2 && await page.locator('input.ed-answer').count() && !(await page.locator('.ed-question').innerText()).includes('Grammar')) {
      const right = await answerOf(page);
      if (checked === 0) {
        await page.locator('.ed-answer').fill(`${right}q`); await button(page, 'Check').click(); await page.locator('.ed-retry').waitFor(); await shot(page, '14-retry');
        await page.locator('.ed-answer').fill(right); await page.keyboard.press('Enter'); await page.locator('.ed-sheet-head b', { hasText: 'Right' }).waitFor();
      } else {
        await page.locator('.ed-answer').fill('zzz'); await page.keyboard.press('Enter'); await page.getByText('My answer was right').waitFor(); await shot(page, '15-wrong-typed');
        await page.getByText('My answer was right').click(); await page.locator('.ed-sheet-head b', { hasText: 'Right' }).waitFor();
      }
      checked++;
    } else await answer(page);
    await next(page); await page.waitForFunction(() => !document.querySelector('.ed-sheet'));
  }
  assert.equal(checked, 2, 'both typed cases were met');

  step = 'every question type';
  for (let d = 0; d < 16; d++) {
    await nextDay(page, d < 6 ? 1 : 4); await page.goto(`${URL_}review`); await page.getByRole('heading', { name: 'Review', exact: true }).waitFor();
    if (d === 1) await lesson(page, 'b1-friends-and-family-l3');
    if (d === 3) await lesson(page, 'b1-friends-and-family-l4');
    await page.goto(`${URL_}review/session`); await page.locator('.ed-question, .ui-empty').first().waitFor();
    while (await page.locator('.ed-question').count()) {
      const task = clean(await page.locator('.ed-question h1').innerText());
      if (task === 'Find and fix the mistake') {
        const bad = await page.locator('.ed-answer').inputValue();
        const fix = sentences.flatMap((s) => s.blanks.flatMap((b) => b.wrong.map((w) => [s, b, w]))).find(([s, b, w]) => { const i = s.text.indexOf(b.answer); return s.text.slice(0, i).toLowerCase() + w.toLowerCase() + s.text.slice(i + b.answer.length).toLowerCase() === bad.toLowerCase(); });
        assert(fix, `No fix for "${bad}"`);
        await shot(page, '16-fix'); await page.locator('.ed-answer').fill(fix[0].text); await button(page, 'Check').click(); await page.locator('.ed-sheet-head b', { hasText: 'Right' }).waitFor();
      } else { if (task === 'Put the words in order') await shot(page, '17-order'); await answer(page); }
      await next(page); await page.waitForFunction(() => !document.querySelector('.ed-sheet'));
    }
  }

  step = 'item cards';
  for (const [id, n] of [['w:trust:verb', 'word'], ['c:lose-touch', 'collocation'], ['g:present-perfect', 'grammar']]) {
    await page.goto(`${URL_}item/${encodeURIComponent(id)}`); await page.getByText('Your progress').waitFor(); await shot(page, `18-item-${n}`, true);
  }
  await page.locator('.ed-skill').first().click(); await page.getByText('Next check').waitFor(); await page.getByText('Why these levels?').click(); await shot(page, '19-item-open', true);

  step = 'games leave the review schedule alone';
  const schedule = () => page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('english-dojo'); r.onsuccess = () => { const q = r.result.transaction('cards').objectStore('cards').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.map((c) => `${c.id} ${c.due} ${c.stage}`).join('\n')); }; }; }));
  const before = await schedule();
  await page.goto(`${URL_}games/flashcards`); await page.locator('.ed-flash').waitFor(); await shot(page, '20-flash-front');
  await page.locator('.ed-flash').click(); await shot(page, '21-flash-back'); await button(page, 'Again').click();
  for (let i = 0; i < 10; i++) { await button(page, 'Know').click(); await page.clock.runFor(100); }
  await page.getByText('9 of 10 known').waitFor(); await shot(page, '22-flash-done');
  await page.goto(`${URL_}games/typing`); await page.locator('.ed-question').waitFor(); await play(page, { misses: [2], prefix: '23-typing' }); await page.getByText('9 of 10 right').waitFor();
  await page.goto(`${URL_}games/match`); await page.locator('.ed-half').first().waitFor();
  const pairs = items.filter((i) => i.kind === 'collocation').map((c) => { const w = c.phrase.split(' '), g = c.gap.split(' '), at = w.findIndex((_, i) => g.every((x, j) => w[i + j] === x)); const b = w.slice(0, at).join(' '), a = w.slice(at + g.length).join(' '); return b && a ? [`${b} … ${a}`, c.gap] : b ? [b, c.gap] : [c.gap, a]; });
  const cols = page.locator('.ed-halves > div');
  await cols.nth(0).locator('button').nth(0).click(); await page.clock.runFor(42_000);
  await cols.nth(0).locator('button').nth(0).click();
  for (const l of await cols.nth(0).locator('button span:first-child').allInnerTexts()) {
    const rights = await cols.nth(1).locator('button span:first-child').allInnerTexts();
    const p = pairs.find((x) => x[0] === l && rights.includes(x[1]));
    await cols.nth(0).locator('button').filter({ hasText: l }).first().click(); await cols.nth(1).locator('button').filter({ hasText: new RegExp(`^${p[1]}`) }).first().click();
    if (l) await shot(page, '24-match');
  }
  await page.getByText('All five matched').waitFor(); await button(page, 'Continue').click(); await page.getByText('Your best time so far').waitFor();
  assert.equal(await schedule(), before, 'a game changed a stage or a date');

  step = 'settings and backup';
  await page.goto(`${URL_}settings`); await page.getByLabel('Exam date').fill('2027-04-20'); await page.getByText('days left').waitFor();
  await button(page, 'Raise band').click(); await page.getByText('Path: B1, B2, C1').waitFor(); await button(page, 'Lower band').click(); await page.getByText('Path: B1, B2', { exact: true }).waitFor();
  await shot(page, '25-settings', true);
  assert.equal(await schedule(), before, 'settings changed a card');
  await page.evaluate(() => { navigator.canShare = () => false; });
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Export').click()]);
  const path = await file.path();
  await page.locator('input[type=file]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"english-dojo"}') });
  await page.getByText('Nothing was changed').waitFor();
  await page.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: readFileSync(path) });
  await page.getByText('Replace your progress?').waitFor(); await shot(page, '26-restore'); await button(page, 'Replace').click(); await page.getByText('Progress restored').waitFor();
  assert.equal(await schedule(), before, 'the restore changed something');
  await page.goto(URL_); await page.getByText('days to your exam').waitFor(); await shot(page, '27-home', true);
  await page.goto(`${URL_}learn`); await shot(page, '28-learn', true);
  step = 'the floating bar shrinks while scrolling';
  await page.goto(`${URL_}settings`); await page.getByRole('heading', { name: 'Settings' }).waitFor();
  const bar = async () => { await new Promise((r) => setTimeout(r, 450)); return page.locator('.ui-nav').boundingBox(); };
  await page.evaluate(() => scrollTo(0, 0)); const big = await bar(); await shot(page, '29-bar-full');
  await page.evaluate(() => scrollBy(0, 150)); await page.evaluate(() => scrollBy(0, 60));
  const small = await bar(); await shot(page, '29-bar-small');
  assert(big.x >= 12 && big.y + big.height <= 844 - 12, 'the bar does not float');
  assert(small.width < big.width - 60 && small.height <= big.height - 10 && small.height >= 44, `the bar did not shrink: ${JSON.stringify([big, small])}`);
  await page.evaluate(() => scrollBy(0, -30)); assert.equal((await bar()).width, big.width, 'the bar did not grow back');
  step = 'dark mode';
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const [to, n] of [['', 'home'], ['learn', 'learn'], ['review', 'review'], ['settings', 'settings'], ['item/w%3Atrust%3Averb', 'item'], ['games/match', 'match'], ['games/flashcards', 'flash']]) { await page.goto(URL_ + to); await shot(page, `30-dark-${n}`, true); }

  step = 'nothing wider than the screen';
  for (const width of [320, 390, 820, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const to of ['', 'learn', 'review', 'settings', 'item/w%3Atrust%3Averb', 'item/g%3Apresent-perfect', 'games/match', 'games/flashcards', 'placement']) {
      await page.goto(URL_ + to); await page.locator('h1, .ed-flash, .ed-clock').first().waitFor();
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert(over <= 0, `${to || 'home'} is ${over}px too wide at ${width}`);
    }
  }
  await page.emulateMedia({ colorScheme: 'light' });

  step = 'placement';
  const two = await open({ width: 1280, height: 900 });
  await two.page.goto(`${URL_}placement`); await two.page.getByText('Find your starting point').waitFor(); await shot(two.page, '40-placement');
  await button(two.page, 'Start the check').click(); await two.page.locator('.ed-question').waitFor(); await shot(two.page, '41-placement-question');
  await play(two.page); assert.equal(await two.page.getByText('4 of 4, passed').count(), 6); await shot(two.page, '42-placement-done');
  await two.page.goto(URL_); await two.page.getByText('Every lesson is done').waitFor(); await two.context.close();

  step = 'a computer, side bar and top bar';
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const [to, n] of [['', 'home'], ['learn', 'learn'], ['review', 'review'], ['settings', 'settings'], ['item/w%3Atrust%3Averb', 'item'], ['review/session', 'session']]) { await page.goto(URL_ + to); await shot(page, `50-pc-${n}`); }
  await page.goto(URL_); await button(page, 'Move bar to the top').click(); await page.locator('[data-nav=top]').waitFor(); await shot(page, '51-pc-top');

  step = 'offline';
  await page.evaluate(() => navigator.serviceWorker.ready); await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  context.offlineNow = true; await context.setOffline(true);
  const again = await lesson(page, 'b1-friends-and-family-l5'); assert(again >= 12);
  await page.getByText('Daily goal').first().waitFor();
  await nextDay(page); await page.goto(`${URL_}review/session`); await page.locator('.ed-question').waitFor(); await play(page); await page.getByText('Review done').waitFor();
  const caches_ = await page.evaluate(async () => [await caches.keys(), Object.keys(localStorage)]);
  assert(caches_.flat().every((k) => k.startsWith('english-dojo')), `Names outside english-dojo: ${caches_}`);

  assert.deepEqual(problems, []);
  console.log('The app works end to end.');
} catch (e) {
  console.error(`Failed at: ${step}\n${e.message}\n${problems.join('\n')}`);
  for (const c of browser.contexts()) for (const p of c.pages()) { await p.screenshot({ path: '/tmp/e2e-failed.png' }).catch(() => {}); console.error(p.url()); }
  process.exitCode = 1;
} finally {
  await browser.close();
  try { process.kill(-server.pid); } catch { /* already gone */ }
}
