import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
/** Ordered SQL migrations (0001_*.sql, 0002_*.sql …). */
export async function migrations(): Promise<{ name: string; sql: string }[]> {
  const files = (await readdir(dir)).filter(f => /^\d{4}_.*\.sql$/.test(f)).sort();
  return Promise.all(files.map(async name => ({ name, sql: await readFile(path.join(dir, name), 'utf8') })));
}
