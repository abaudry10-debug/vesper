#!/usr/bin/env node
// Joue une scène (fichier JSON) dans Chrome sans écran, et la filme.
//
//   node tools/clips/run-scene.mjs tools/clips/scenes/reveil.json [--dist dossier] [--out dossier]
//
// Écrit, dans tools/clips/out/<nom de la scène>/ :
//   video.webm    l'image (Playwright filme en pixels CSS, à la taille de la fenêtre)
//   audio.webm    le son du jeu (WebAudio), s'il y en a eu
//   capture.json  les repères (secondes depuis le début de la vidéo), le cadre de l'écran de jeu,
//                 la position du héros à chaque repère, et le décalage du son
// La forme d'une scène est décrite dans tools/clips/README.md.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, writeFileSync, existsSync, statSync, renameSync, readdirSync, rmSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');

// ---------- arguments ----------
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const sceneFile = args.find((a) => a.endsWith('.json'));
if (!sceneFile) {
  console.error('usage : node tools/clips/run-scene.mjs scene.json [--dist dossier] [--out dossier] [--name nom] [--verbose]');
  process.exit(1);
}
const scene = JSON.parse(readFileSync(sceneFile, 'utf8'));
const VERBOSE = args.includes('--verbose');
const name = opt('--name', scene.name ?? basename(sceneFile, '.json'));
const { ensureVersion } = await import('./build-version.mjs');
// "version": "dbe4a74" : une ancienne version, construite à part (build-version.mjs)
const dist = resolve(opt('--dist', scene.version ? ensureVersion(scene.version) : scene.dist ? resolve(dirname(sceneFile), scene.dist) : join(ROOT, 'dist')));
const outDir = resolve(opt('--out', join(HERE, 'out', name)));
if (!existsSync(join(dist, 'index.html'))) {
  console.error(`Pas de jeu construit dans ${dist} : lancez d'abord « npm run build ».`);
  process.exit(1);
}

// ---------- un petit serveur pour le dossier du jeu ----------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json', '.map': 'application/json' };
function serve(dir) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = join(dir, path);
    if (!file.startsWith(dir)) return res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

// ---------- le son : on branche une « prise » sur la sortie WebAudio, et on l'enregistre ----------
const AUDIO_TAP = () => {
  const taps = new WeakMap();
  const tapOf = (ctx) => {
    let t = taps.get(ctx);
    if (t) return t;
    const dest = ctx.createMediaStreamDestination();
    const rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus' });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.start(500);
    t = { dest, rec, chunks, start: performance.timeOrigin + performance.now() };
    taps.set(ctx, t);
    window.__audioTaps = window.__audioTaps || [];
    window.__audioTaps.push(t);
    return t;
  };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (target, ...rest) {
    const r = connect.call(this, target, ...rest);
    if (target instanceof AudioDestinationNode) connect.call(this, tapOf(target.context).dest);
    return r;
  };
  window.__audioStop = async () => {
    const t = (window.__audioTaps || [])[0];
    if (!t) return null;
    await new Promise((ok) => {
      t.rec.onstop = ok;
      t.rec.stop();
    });
    const buf = await new Blob(t.chunks, { type: 'audio/webm' }).arrayBuffer();
    let bin = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { start: t.start, data: btoa(bin) };
  };
};

// ---------- les touches ----------
const KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', a: ' ', b: 'Backspace', menu: 'Escape', bag: 'i', journal: 'j' };
const LETTER = { U: 'up', D: 'down', L: 'left', R: 'right' };
const DELTA = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const server = await serve(dist);
  const base = `http://127.0.0.1:${server.address().port}/`;
  const [vw, vh] = scene.viewport ?? [540, 1168];
  const q = new URLSearchParams({ capture: '', ...(scene.lang ? { lang: scene.lang } : {}), ...(scene.pad === false ? { pad: '0' } : {}), ...(scene.zoom ? { zoom: String(scene.zoom) } : {}) });
  const url = base + '?' + q.toString().replace('capture=', 'capture') + (scene.query ? '&' + scene.query : '');

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width: vw, height: vh }, recordVideo: { dir: outDir, size: { width: vw, height: vh } } });
  await context.addInitScript(AUDIO_TAP);
  const t0 = Date.now(); // la vidéo commence avec la page
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const now = () => (Date.now() - t0) / 1000;
  const marks = {};
  const heroAt = {};

  await page.goto(url);
  await page.waitForFunction(() => document.readyState === 'complete');
  await sleep(scene.boot ?? 800);
  const hasApi = await page.evaluate(() => !!window.__capture);
  if (!hasApi) console.log('(pas d’API de capture dans cette version du jeu : touches seulement)');
  const cap = (fn, ...a) => page.evaluate(([fn, a]) => window.__capture[fn](...a), [fn, a]);
  const state = () => (hasApi ? cap('state') : page.evaluate(() => ({ dialog: !!document.getElementById('dialog') && !document.getElementById('dialog').hidden })));

  // ---------- la mise en place ----------
  const s = scene.setup ?? {};
  if (s.click) await page.click(s.click);
  if (hasApi) {
    if (s.chapter || s.start) await cap(s.start === 'resume' ? 'resume' : 'start', s.chapter ?? 'vesper');
    await sleep(300);
    if (s.skipIntro) await cap('skipIntro');
    if (s.flags) await cap('flags', s.flags);
    if (s.items) await cap('items', s.items);
    if (s.clues) await cap('clues', s.clues);
    if (s.warp) await cap('warp', ...s.warp);
  }

  // ---------- les étapes ----------
  async function press(key, hold = 60) {
    await page.keyboard.down(key);
    await sleep(hold);
    await page.keyboard.up(key);
  }
  async function move(dir, tiles) {
    const key = KEYS[dir];
    if (!hasApi) {
      // sans API : les durées mesurées à la main (une case ≈ 90 ms, puis ≈ 165 ms par case)
      return press(key, 90 + 165 * (tiles - 1));
    }
    const from = await cap('hero');
    const map0 = (await cap('state')).map;
    const [dx, dy] = DELTA[dir];
    const tx = from.x + dx * tiles, ty = from.y + dy * tiles;
    await page.keyboard.down(key);
    // on relâche dès que le dernier pas commence (la position change au début du pas)
    await page
      .waitForFunction(
        ([tx, ty, map0]) => {
          const s = window.__capture.state();
          return (s.x === tx && s.y === ty) || s.map !== map0 || s.dialog;
        },
        [tx, ty, map0],
        { polling: 'raf', timeout: 2000 + tiles * 600 },
      )
      .catch(() => console.log(`  (bloqué en allant ${dir} : arrêt avant ${tiles} cases)`));
    await page.keyboard.up(key);
    await page.waitForFunction(() => !window.__capture.state().moving, null, { polling: 'raf' });
  }
  async function dialog(step) {
    // A jusqu'à la fin du dialogue : on laisse chaque ligne s'écrire, puis le temps de la lire
    const perChar = step.perChar ?? 28, minRead = step.readMs ?? 900;
    for (let i = 0; i < 200; i++) {
      if (!(await state()).dialog) {
        // sans API, la boîte peut se cacher entre deux écrans de l’intro : on revérifie un peu plus tard
        if (hasApi) return;
        await sleep(step.gapMs ?? 1500);
        if (!(await state()).dialog) return;
      }
      if (hasApi) await page.waitForFunction(() => !window.__capture.dialogTyping(), null, { polling: 100, timeout: 20000 }).catch(() => {});
      else await sleep(600);
      const len = await page.evaluate(() => document.getElementById('dialog-text')?.textContent.length ?? 0);
      await sleep(Math.max(minRead, len * perChar));
      if (step.lines !== undefined && i >= step.lines) return;
      await press(' ');
      await sleep(120);
    }
  }

  async function runStep(step, label) {
    if (step.mark !== undefined) {
      marks[step.mark] = now();
      if (hasApi) heroAt[step.mark] = await cap('heroRect');
      console.log(`  ${marks[step.mark].toFixed(2)} s  ${step.mark}`);
    } else if (step.wait !== undefined) await sleep(step.wait);
    else if (step.move) await move(step.move, step.tiles ?? 1);
    else if (step.path) {
      // « RRUUL », ou « R3 U2 L » : une lettre par case, ou une lettre et un nombre
      for (const m of step.path.replace(/\s+/g, '').matchAll(/([UDLR])(\d*)/g)) {
        await move(LETTER[m[1]], Number(m[2] || 1));
        if (step.pause) await sleep(step.pause);
      }
    } else if (step.face) {
      if (hasApi) await page.evaluate((d) => (window.__capture.game().dir = d), step.face);
      else await press(KEYS[step.face], 40);
    } else if (step.press) await press(KEYS[step.press] ?? step.press, step.hold ?? 60);
    else if (step.type) {
      for (const ch of step.type) {
        await press(ch === '\n' ? 'Enter' : ch, 50);
        await sleep(step.gap ?? 180);
      }
    } else if (step.click) await page.click(step.click);
    else if (step.dialog) await dialog(step);
    else if (step.waitFor) await page.waitForFunction(step.waitFor, null, { polling: 100, timeout: step.timeout ?? 30000 });
    else if (step.call) await cap(step.call, ...(step.args ?? []));
    else if (step.eval) await page.evaluate(step.eval);
    else console.log(`  étape inconnue : ${label}`);
  }
  // la position du héros à l’écran, dix fois par seconde : edit.mjs s’en sert pour un cadre qui le suit
  const track = [];
  let tracking = hasApi;
  const poller = (async () => {
    while (tracking) {
      const r = await cap('heroRect').catch(() => null);
      if (r) track.push([Number(now().toFixed(3)), Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h)]);
      await sleep(100);
    }
  })();
  for (const step of scene.steps ?? []) {
    const label = JSON.stringify(step);
    try {
      await runStep(step, label);
    } catch (e) {
      // une étape ratée ne doit pas faire perdre la vidéo : on le dit, et on continue
      console.log(`  ✗ ${label} : ${String(e.message ?? e).split('\n')[0]}`);
      errors.push(`étape ${label}`);
    }
    if (VERBOSE && hasApi) {
      const st = await cap('state');
      console.log(`    ${label.slice(0, 50).padEnd(50)} → ${st.map} (${st.x},${st.y}) ${st.dir}${st.dialog ? ' [dialogue]' : ''} chaleur:${st.heat}`);
    }
  }
  marks.end = marks.end ?? now();
  tracking = false;
  await poller;
  await sleep(scene.tail ?? 500);

  // ---------- on range ----------
  const screen = await page.evaluate(() => {
    const el = document.getElementById('screen') ?? document.querySelector('canvas');
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  });
  const audio = await page.evaluate(() => window.__audioStop?.()).catch(() => null);
  const video = page.video();
  await context.close();
  await browser.close();
  server.close();
  const raw = await video.path();
  renameSync(raw, join(outDir, 'video.webm'));
  for (const f of readdirSync(outDir)) if (f.endsWith('.webm') && f !== 'video.webm') rmSync(join(outDir, f));
  let audioOffset = null;
  if (audio?.data) {
    writeFileSync(join(outDir, 'audio.webm'), Buffer.from(audio.data, 'base64'));
    audioOffset = (audio.start - t0) / 1000; // où le son commence, dans la vidéo
  }
  const info = { scene: name, viewport: [vw, vh], screen, marks, hero: heroAt, track, audio: audio?.data ? 'audio.webm' : null, audioOffset, errors };
  writeFileSync(join(outDir, 'capture.json'), JSON.stringify(info, null, 2));
  console.log(`→ ${outDir} (vidéo${audio?.data ? ' + son' : ', sans son'})${errors.length ? ' — erreurs : ' + errors.join(' | ') : ''}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
