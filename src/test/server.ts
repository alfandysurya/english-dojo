// Stands in for the database functions in supabase/migrations, with the same rules.
import type { Remote, RemoteRow } from '../data/sync';

export class FakeServer implements Remote {
  generation = 0;
  pushed = 0;
  private seq = 0;
  private rows = new Map<string, RemoteRow & { seq: number }>();
  private top = () => Math.max(0, ...[...this.rows.values()].map((r) => r.seq));
  /** The three calls without `this`, so a test can replace one. */
  api: Remote = { pull: (a) => this.pull(a), push: (r, l, g) => this.push(r, l, g), startGeneration: () => this.startGeneration() };

  async pull(after: number) {
    const rows = [...this.rows.values()].filter((r) => r.seq > after).sort((a, b) => a.seq - b.seq).slice(0, 500);
    return structuredClone({ generation: this.generation, rows });
  }
  async push(rows: RemoteRow[], last: number, generation: number) {
    if (generation !== this.generation || this.top() > last) return { behind: true as const };
    if (rows.length > 500) throw new Error('Too many rows in one go');
    for (const r of rows) this.rows.set(`${r.tbl}|${r.key}`, { ...structuredClone(r), seq: ++this.seq });
    this.pushed += rows.length;
    return { behind: false as const, seq: Math.max(this.top(), last) };
  }
  async startGeneration() {
    this.rows.clear();
    return ++this.generation;
  }
}
