#!/usr/bin/env node
// Extrait les sprites du jeu (dessinés en code, src/engine/sprites.ts) en pixels, pour les outils de clips :
// la mascotte posée sur l'écran, le format « Pixel par pixel ». Ils viennent du build dev (dist/, npm run build).
//
//   node tools/clips/sprites.mjs        → tools/clips/out/sprites.json
//
// Chaque sprite : { w, h, px: [« #rrggbb » ou null (transparent), ligne par ligne] }.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const DIST = join(ROOT, 'dist');
export const SPRITES_FILE = join(HERE, 'out', 'sprites.json');

/** Les sprites voulus : un nom → l'appel au module sprites.js du jeu. */
const WANTED = {
  dogRight: "m.dogSprite('right', { pose: 'stand' })",
  dogRightWalk: "m.dogSprite('right', { pose: 'stand', frame: 1 })",
  dogRightHappy: "m.dogSprite('right', { pose: 'stand', eye: 'happy', tail: 0 })",
  dogSit: "m.dogSprite('left', { pose: 'sit' })",
  dogSitHappy: "m.dogSprite('left', { pose: 'sit', eye: 'happy', tail: 0 })",
  dogSitWide: "m.dogSprite('left', { pose: 'sit', eye: 'wide', earsDown: true })",
  dogOff: "m.dogSprite('right', { pose: 'lie', off: true })",
  heroDown: "m.hero('down', 0)",
  heroRight: "m.hero('right', 0)",
};

export async function extractSprites() {
  if (!existsSync(join(DIST, 'js/engine/sprites.js'))) {
    console.log('Build du jeu (npm run build)…');
    const r = spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit' });
    if (r.status !== 0) process.exit(1);
  }
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const server = createServer((q, r) => {
    const f = join(DIST, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(DIST) || !existsSync(f) || statSync(f).isDirectory()) return r.writeHead(404).end();
    r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f));
  }).listen(0);
  const { chromium } = createRequire(join(HERE, 'package.json'))('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`http://localhost:${server.address().port}/index.html`);
    const out = await page.evaluate(async (wanted) => {
      const m = await import('/js/engine/sprites.js');
      const res = {};
      for (const [name, call] of Object.entries(wanted)) {
        const cv = new Function('m', `return ${call}`)(m);
        const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        const px = [];
        for (let i = 0; i < d.length; i += 4) px.push(d[i + 3] < 128 ? null : '#' + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
        res[name] = { w: cv.width, h: cv.height, px };
      }
      return res;
    }, WANTED);
    mkdirSync(dirname(SPRITES_FILE), { recursive: true });
    writeFileSync(SPRITES_FILE, JSON.stringify(out));
    return out;
  } finally {
    await browser.close();
    server.close();
  }
}

/** Les sprites, extraits une fois (refaits si le build du jeu est plus récent). */
export async function sprites() {
  const built = existsSync(join(DIST, 'js/engine/sprites.js')) ? statSync(join(DIST, 'js/engine/sprites.js')).mtimeMs : Infinity;
  if (existsSync(SPRITES_FILE) && statSync(SPRITES_FILE).mtimeMs > built) return JSON.parse(readFileSync(SPRITES_FILE, 'utf8'));
  return extractSprites();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await extractSprites();
  for (const [k, v] of Object.entries(s)) console.log(`${k} : ${v.w}×${v.h}, ${v.px.filter(Boolean).length} pixels`);
}
