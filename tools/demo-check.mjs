#!/usr/bin/env node
// Vérifie la démo dans un vrai navigateur (Playwright, installé avec tools/clips) :
//   1. chaque objet de chaque carte de la démo, dans plusieurs états de la partie, en français et en anglais :
//      pas d'erreur, pas de réplique vide (un texte retiré par erreur à la compilation) ;
//   2. la partie jusqu'au bout : Pixel réveillé, la vague, l'écran « À suivre… » ;
//   3. la sauvegarde de la démo n'écrit pas celle du jeu complet.
//
//   node scripts/build.mjs demo-test && node tools/demo-check.mjs
//
// dist-demo-test/ est la démo exacte, plus le mode capture pour la piloter (jamais publiée).
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(ROOT, 'tools/clips/package.json'));
const { chromium } = require('playwright');
const DIR = join(ROOT, 'dist-demo-test');
if (!existsSync(DIR)) {
  console.error('Construisez d’abord : node scripts/build.mjs demo-test');
  process.exit(1);
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png' };
const server = createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = join(DIR, p);
  if (!f.startsWith(DIR) || !existsSync(f) || statSync(f).isDirectory()) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f));
}).listen(0);
const port = server.address().port;

const STATES = {
  'début': [],
  'sonde et pelle': ['firstOutside', 'wave1Done', 'researchOpen', 'sondeHint', 'knowsBattery'],
  'Pixel réveillé': ['firstOutside', 'wave1Done', 'researchOpen', 'sondeHint', 'knowsBattery', 'batteryFound', 'pixelOn', 'memo1Found'],
};
let problems = 0;
const browser = await chromium.launch();
for (const lang of ['fr', 'en']) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${port}/?capture&lang=${lang}`);
  await page.waitForFunction(() => !!window.__capture);
  await page.evaluate(() => (window.__capture.start('vesper'), window.__capture.skipIntro()));
  // 1. tous les objets, dans chaque état
  for (const [label, flags] of Object.entries(STATES)) {
    const report = await page.evaluate(async (flags) => {
      const C = window.__capture, g = C.game();
      const out = { objects: 0, lines: 0, empty: [], errors: [] };
      const maps = ['lab', 'vesper', 'quartier', 'research', 'centrale'];
      const D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
      const lines = [];
      const box = document.getElementById('dialog-text');
      for (const map of maps) {
        g.flags.clear();
        for (const f of flags) g.flags.add(f);
        C.warp(map, 1, 1);
        for (const o of [...g.map.objects]) {
          if (!o.script) continue;
          // se placer à côté de l'objet, tourné vers lui
          const spot = Object.entries(D).map(([dir, [dx, dy]]) => ({ dir, x: o.x - dx, y: o.y - dy })).find((s) => !g.blocked(s.x, s.y)) ?? { dir: 'up', x: o.x, y: o.y + 1 };
          g.x = spot.x; g.y = spot.y; g.dir = spot.dir; g.moving = null;
          const U = window.__ui;
          for (const close of ['closeDialog', 'closeRadio', 'closeViewer', 'closeSwitches', 'closeTerminal']) U[close]?.();
          if (U.keypadOpen()) document.getElementById('keypad-cancel').click();
          g.locked = false; g.blackout = false; g.cut = null;
          if (g.map.id !== map) C.warp(map, spot.x, spot.y, spot.dir);
          const why = ['journalOpen', 'keypadOpen', 'overlayOpen', 'bagOpen'].filter((k) => U[k]());
          if (why.length) out.errors.push(`${map}/${o.id} : resté ouvert ${why.join(', ')}`);
          try {
            g.interact();
          } catch (e) {
            out.errors.push(`${map}/${o.id}: ${e.message}`);
          }
          out.objects++;
          // lire le dialogue jusqu'au bout (le texte s'écrit lettre à lettre : on le fait finir)
          for (let i = 0; i < 200 && C.dialogOpen(); i++) {
            await new Promise((r) => setTimeout(r, 30));
            const t = box?.textContent ?? '';
            if (!C.dialogTyping()) out.lines++;
            if (/^\s*$|undefined|\[object/.test(t) && !C.dialogTyping()) out.empty.push(`${map}/${o.id}: « ${t} »`);
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); // le bouton A
          }
          // fermer ce qui a pu s'ouvrir (clavier, visionneuse…)
          document.querySelectorAll('#keypad:not([hidden]) .kp-cancel, #viewer-close').forEach((b) => b.click?.());
          C.skipIntro();
        }
      }
      return out;
    }, flags);
    const bad = [...report.errors, ...report.empty];
    console.log(`${lang} · ${label} : ${report.objects} objets, ${report.lines} répliques${bad.length ? ' — PROBLÈMES :\n  ' + bad.join('\n  ') : ', rien à signaler'}`);
    problems += bad.length;
  }
  // 2. la fin : Pixel réveillé, dehors ; la vague arrive, le héros reste dehors (Pixel le ramène au labo),
  //    la vague passe, le lac s'évapore, l'écran de fin s'affiche
  await page.evaluate(() => {
    const C = window.__capture, g = C.game();
    C.skipIntro();
    g.flags.clear();
    C.flags(['firstOutside', 'wave1Done', 'researchOpen', 'sondeHint', 'knowsBattery', 'batteryFound', 'pixelOn']);
    C.warp('vesper', 7, 6, 'down');
  });
  const waved = await page.waitForFunction(() => window.__capture.state().heat !== 'none', null, { timeout: 20000 }).then(() => true, () => false);
  // les répliques de la fin (Pixel, le lac) : on les fait défiler
  const tapper = setInterval(() => page.evaluate(() => window.__capture.dialogOpen() && !window.__capture.dialogTyping() && window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))).catch(() => {}), 700);
  const ended = await page.waitForSelector('.demo-end', { timeout: 120000 }).then(() => true, () => false);
  clearInterval(tapper);
  const endText = ended ? await page.textContent('.demo-end') : '';
  const saves = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('save')));
  console.log(`${lang} · fin : vague ${waved ? 'oui' : 'NON'}, écran de fin ${ended ? 'oui' : 'NON'} — « ${endText.replace(/\s+/g, ' ').trim()} » ; sauvegardes : ${saves.join(', ')}`);
  if (!waved || !ended || saves.includes('vesper-save-v2')) problems++;
  if (errors.length) (console.log(`${lang} · erreurs : ${errors.join(' | ')}`), (problems += errors.length));
  await page.close();
}
await browser.close();
server.close();
console.log(problems ? `${problems} problème(s)` : 'Démo vérifiée.');
process.exit(problems ? 1 : 0);
