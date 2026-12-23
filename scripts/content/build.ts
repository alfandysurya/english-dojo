// npm run content          approved units only: what gets published
// npm run content:drafts   every unit, for trying the app on this computer
// npm run content:ids      records newly approved ids in content/published-ids.json
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { buildContent, sourceReport } from './lib.ts';

const drafts = process.argv.includes('--drafts');
const IDS = 'content/published-ids.json';
const KNOWN = 'content/known.csv';
const OUT = 'public/content';

const files = readdirSync('content/units').filter((f) => f.endsWith('.json')).map((name) => ({ name, json: JSON.parse(readFileSync(`content/units/${name}`, 'utf8')) as unknown }));
const publishedIds = JSON.parse(readFileSync(IDS, 'utf8')) as string[];
const knownWords = existsSync(KNOWN) ? new Set(readFileSync(KNOWN, 'utf8').split(/[\r\n,]+/).map((w) => w.trim().toLowerCase()).filter(Boolean)) : null;
const r = buildContent({ files, publishedIds, knownWords, drafts });

const missing = r.approvedIds.filter((id) => !publishedIds.includes(id));
if (process.argv.includes('--ids')) writeFileSync(IDS, `${JSON.stringify([...publishedIds, ...missing].sort(), null, 1)}\n`);
else if (missing.length && !drafts) r.errors.push(`${missing.length} approved ids are not in ${IDS} yet: run "npm run content:ids"`);

// Nothing private in a public repository
const tracked = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter((f) => f && existsSync(f));
for (const f of tracked) {
  if (/\.pdf$/i.test(f) || f.startsWith('private/')) { r.errors.push(`${f} must not be in the repository`); continue; }
  if (f === 'package-lock.json' || !/\.(json|ts|tsx|md|sql|yml|css|html|csv|txt)$/.test(f)) continue;
  const mail = readFileSync(f, 'utf8').match(/[\w.+-]+@[\w-]+\.[a-z]{2,}(?:\.[a-z]{2,})?/gi)?.filter((m) => !/@(example\.com|users\.noreply\.github\.com)$/i.test(m));
  if (mail?.length) r.errors.push(`${f} holds an email address`);
}

for (const w of r.warnings) console.warn(`Warning: ${w}`);
if (r.errors.length) { console.error(`${r.errors.length} problems in the lessons:\n${r.errors.map((e) => `  ${e}`).join('\n')}`); process.exit(1); }

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const hash = createHash('sha256');
const levels = r.levels.map((l) => {
  const file = `${l.level.toLowerCase()}.json`, body = JSON.stringify(l);
  hash.update(body);
  writeFileSync(`${OUT}/${file}`, body);
  return { level: l.level, file };
});
writeFileSync(`${OUT}/manifest.json`, JSON.stringify({ version: hash.digest('hex').slice(0, 12), levels }));
const items = r.levels.flatMap((l) => l.items);
console.log(`Built ${r.levels.reduce((n, l) => n + l.units.length, 0)} units with ${items.length} items${drafts ? ', drafts included' : ''}.`);
if (r.heldBack.length) console.log(`Waiting for approval, left out: ${r.heldBack.join(', ')}`);
if (items.length) console.log(`Items by source:\n${sourceReport(r.levels).join('\n')}`);
