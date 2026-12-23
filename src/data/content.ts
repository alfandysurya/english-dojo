// Loads the built lessons. The files are part of the app, so they also open with no connection once it is installed.
import { indexContent, type Content } from '../domain/content';
import type { Level, LevelContent } from '../domain/model';

export async function loadContent(base = import.meta.env.BASE_URL): Promise<Content & { version: string }> {
  const get = async <T,>(file: string): Promise<T> => {
    const r = await fetch(`${base}content/${file}`);
    if (!r.ok) throw new Error(`Could not load the lessons (${file}, ${r.status}).`);
    return r.json() as Promise<T>;
  };
  const manifest = await get<{ version: string; levels: { level: Level; file: string }[] }>('manifest.json');
  const levels = await Promise.all(manifest.levels.map((l) => get<LevelContent>(l.file)));
  return { ...indexContent(levels), version: manifest.version };
}
