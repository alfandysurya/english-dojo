// The two trial units, built the way the app builds them, so the rules are tested on real lessons.
import { readFileSync, readdirSync } from 'node:fs';
import { buildContent } from '../../scripts/content/lib';
import { indexContent } from '../domain/content';

export const files = () => readdirSync('content/units').filter((f) => f.endsWith('.json'))
  .map((name) => ({ name, json: JSON.parse(readFileSync(`content/units/${name}`, 'utf8')) }));
export const built = () => buildContent({ files: files(), publishedIds: [], knownWords: null, drafts: true });
export const content = indexContent(built().levels);
/** Local time, so the tests mean the same day in every time zone. */
export const at = (d: number, h = 12, m = 0, month = 1) => new Date(2027, month - 1, d, h, m).getTime();
