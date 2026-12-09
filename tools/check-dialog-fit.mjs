// Vérifie que chaque réplique tient dans la boîte de dialogue sur un écran de 390 px de large.
// Usage : npm run build, puis node tools/check-dialog-fit.mjs [largeur=390] [lignes max=4]
// Pour chaque langue, on affiche chaque réplique (tableaux de chaînes des dictionnaires lang/) dans la vraie
// bulle du jeu et on compte ses lignes. Échoue si une réplique anglaise dépasse le maximum, ou prend
// plus de lignes que la même réplique française quand celle-ci dépasse déjà le maximum.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Playwright : celui de tools/ (npm install dans tools/clips) ou un Playwright déjà installé sur la machine
const { chromium } = createRequire(import.meta.url)('playwright');

const WIDTH = Number(process.argv[2] ?? 390);
const MAX_LINES = Number(process.argv[3] ?? 4);
const root = new URL('..', import.meta.url).pathname;
const dist = join(root, 'dist');
if (!existsSync(join(dist, 'index.html'))) throw new Error('Compile d’abord le jeu : npm run build');

// les dictionnaires, lus depuis les sources (via le chargeur des tests)
const { register } = await import('node:module');
register(pathToFileURL(join(root, 'tests/register.mjs')));
await import(pathToFileURL(join(root, 'tests/register.mjs')).href);
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const dirs = walk(join(root, 'src')).filter((f) => f.endsWith('/lang/fr.ts')).map((f) => f.slice(0, -6));

/** Les répliques : toutes les chaînes rangées dans des tableaux (une bulle par chaîne). */
function lines(v, path, out) {
  if (Array.isArray(v)) v.forEach((x, i) => (typeof x === 'string' ? out.push([`${path}[${i}]`, x]) : lines(x, `${path}[${i}]`, out)));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) lines(x, `${path}.${k}`, out);
  return out;
}
const texts = { fr: [], en: [] };
for (const d of dirs) {
  for (const l of ['fr', 'en']) {
    const mod = (await import(pathToFileURL(join(d, `${l}.ts`)).href)).default;
    texts[l].push(...lines(mod, d.slice(root.length + 4), []));
  }
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/json' };
const server = createServer((req, res) => {
  const p = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const f = existsSync(p) && statSync(p).isDirectory() ? join(p, 'index.html') : p;
  if (!existsSync(f)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f));
}).listen(0);
const port = server.address().port;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: WIDTH, height: 844 } });
await page.goto(`http://localhost:${port}/?lang=fr`);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(1500);
const measure = (list) =>
  page.evaluate((list) => {
    document.getElementById('title').hidden = true;
    const box = document.getElementById('dialog');
    const p = document.getElementById('dialog-text');
    box.hidden = false;
    const lh = parseFloat(getComputedStyle(p).lineHeight) || 20;
    return list.map(([k, t]) => {
      p.textContent = t;
      return [k, t, Math.round(p.getBoundingClientRect().height / lh)];
    });
  }, list);
const fr = await measure(texts.fr);
const en = await measure(texts.en);
await browser.close();
server.close();

// une réplique anglaise ne doit pas dépasser MAX_LINES lignes, sauf si la même réplique française les dépasse déjà
const frLines = new Map(fr.map(([k, , n]) => [k, n]));
const limitOf = (k) => Math.max(MAX_LINES, frLines.get(k) ?? 0);
const bad = en.filter(([k, , n]) => n > limitOf(k));
const hist = (r) => r.reduce((h, x) => ((h[x[2]] = (h[x[2]] ?? 0) + 1), h), {});
console.log(`Largeur ${WIDTH} px — répliques : ${fr.length} fr, ${en.length} en`);
console.log('Lignes par bulle (fr) :', hist(fr));
console.log('Lignes par bulle (en) :', hist(en));
console.log(`Maximum autorisé : ${MAX_LINES} lignes (ou autant que la réplique française)`);
for (const [k, t, n] of bad) console.log(`  TROP LONG (${n} lignes) ${k} : ${t}`);
const badFr = fr.filter((x) => x[2] > MAX_LINES);
for (const [k, t, n] of badFr) console.log(`  (fr, ${n} lignes) ${k} : ${t}`);
process.exit(bad.length ? 1 : 0);
