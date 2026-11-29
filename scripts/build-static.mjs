// Copies only the allowlisted routes from server.mjs into public/ for static hosting (Vercel).
import {mkdir, copyFile, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {routeTable} from '../server.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public');
await rm(out, {recursive: true, force: true});
let n = 0;
for (const [route, src] of Object.entries(routeTable)) {
  // Page routes ("/", "/app", "/brand") become .html files; cleanUrls serves them extensionless.
  const dest = route === '/' ? '/index.html' : path.extname(route) ? route : `${route}.html`;
  const target = path.join(out, dest);
  await mkdir(path.dirname(target), {recursive: true});
  await copyFile(path.join(root, src), target);
  n++;
}
await writeFile(path.join(out, 'health'), JSON.stringify({status: 'ok', mode: 'public-alpha', externalIntegrations: false}));
console.log(`Built ${n + 1} files into public/`);
