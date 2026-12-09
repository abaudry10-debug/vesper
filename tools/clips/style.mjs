// Le style « écran » des clips : tout est dessiné ici, en pixels, sans image ni police externes.
//
//   - un fond animé qui boucle (8 s) : le ciel de Vesper au crépuscule, étoiles, soleil rayé, ville en ruine,
//     poussière qui passe ; chaque pixel du fond fait 4 × 4 pixels de la vidéo, comme le jeu ;
//   - un écran rétro (le cadre, transparent au centre) où passe le jeu ;
//   - Pixel, la mascotte, assis sur le haut de l'écran, et ses bulles (« ! », cœur, « ? », « … ») ;
//   - le format « Pixel par pixel » : un sprite du jeu dessiné pixel après pixel, avec son.
//
// Les fichiers produits vont dans tools/clips/out/.style/ (refaits seulement si ce fichier change).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const W = 1080, H = 1920, FPS = 30, PX = 4;
const LW = W / PX, LH = H / PX; // 270 × 480 pixels « logiques »

/** La mise en page du style écran (pixels de la vidéo, multiples de 4). */
export const FRAME = {
  screen: { x: 72, y: 468, w: 936, h: 912 }, // là où passe le jeu
  bezel: { x: 40, y: 436, w: 1000, h: 1004 }, // le cadre autour
  progress: { x: 72, y: 448, w: 936, h: 8 }, // la barre de progression, dans le bord haut du cadre
  hook: { x: 72, y: 228, w: 800 }, // la boîte de dialogue de l'accroche
  mascot: { x: 916, cell: 8 }, // Pixel, posé sur le cadre (à droite de l'accroche)
  bubble: { x: 960, y: 236 },
  capY: 1262,
  capSize: 96,
};
export const LOOP = 8; // la durée du fond (s) : il boucle sans couture

const VERSION = createHash('sha1').update(readFileSync(fileURLToPath(import.meta.url))).digest('hex').slice(0, 10);
export const CACHE = join(HERE, 'out', '.style', VERSION);

// ---------- dessin ----------
const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const mulberry = (seed) => () => ((seed = (seed + 0x6d2b79f5) | 0), (((seed ^ (seed >>> 15)) * (1 | seed)) >>> 0) / 4294967296);

class Img {
  constructor(w, h, ch = 3) {
    Object.assign(this, { w, h, ch, d: new Uint8Array(w * h * ch) });
  }
  set(x, y, c, a = 255) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * this.ch;
    const [r, g, b] = typeof c === 'string' ? rgb(c) : c;
    if (this.ch === 4) (this.d[i] = r), (this.d[i + 1] = g), (this.d[i + 2] = b), (this.d[i + 3] = a);
    else if (a >= 255) (this.d[i] = r), (this.d[i + 1] = g), (this.d[i + 2] = b);
    else {
      const k = a / 255;
      this.d[i] += (r - this.d[i]) * k;
      this.d[i + 1] += (g - this.d[i + 1]) * k;
      this.d[i + 2] += (b - this.d[i + 2]) * k;
    }
  }
  rect(x, y, w, h, c, a) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c, a);
  }
}

function ffmpeg(args, input) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { input, maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg : ${r.stderr}`);
}
/** Une image RGBA logique → PNG agrandi `scale` fois, pixels nets. */
function png(img, file, scale = PX) {
  ffmpeg(['-f', 'rawvideo', '-pix_fmt', img.ch === 4 ? 'rgba' : 'rgb24', '-s', `${img.w}x${img.h}`, '-i', '-', '-vf', `scale=${img.w * scale}:${img.h * scale}:flags=neighbor`, '-frames:v', '1', file], Buffer.from(img.d));
}

/** Un dégradé tramé (Bayer 4×4) : des bandes de couleur, comme une vieille console. */
function dither(stops, y, x) {
  let i = 0;
  while (i < stops.length - 2 && y >= stops[i + 1][0]) i++;
  const [y0, c0] = stops[i], [y1, c1] = stops[i + 1];
  const k = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
  return k * 16 > BAYER[(y % 4) * 4 + (x % 4)] + 0.5 ? c1 : c0;
}

// ---------- le fond animé ----------
const SKY = [[0, '#0e0818'], [90, '#160c26'], [200, '#22102e'], [330, '#3a1636'], [392, '#6a2440'], [420, '#a8402c'], [446, '#e8742c']];

function background(t) {
  const img = new Img(LW, LH);
  for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) img.set(x, y, dither(SKY, y, x));
  const rnd = mulberry(7);
  // étoiles : scintillent à des rythmes qui tombent juste sur la boucle
  for (let s = 0; s < 90; s++) {
    const x = Math.floor(rnd() * LW), y = Math.floor(rnd() * 300), k = 1 + Math.floor(rnd() * 3), ph = rnd();
    const b = 0.5 + 0.5 * Math.sin(2 * Math.PI * ((t / LOOP) * k + ph));
    const col = rnd() < 0.12 ? '#5ff0e0' : '#f3e6c8';
    const a = Math.round(255 * (0.25 + 0.75 * b) * (y < 200 ? 1 : 0.6));
    img.set(x, y, col, a);
    if (rnd() < 0.15 && b > 0.7) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) img.set(x + dx, y + dy, col, a * 0.5);
  }
  // le soleil, rayé vers le bas
  const sx = 135, sy = 446, sr = 46;
  for (let y = sy - sr; y <= sy; y++) {
    const off = y - (sy - sr);
    if (off > 18 && (off - 18) % 7 >= 7 - Math.floor((off - 18) / 7 + 1)) continue;
    const half = Math.sqrt(Math.max(0, sr * sr - (y - sy) * (y - sy)));
    for (let x = Math.ceil(sx - half); x <= sx + half; x++) img.set(x, y, dither([[sy - sr, '#ffe08a'], [sy - 10, '#ff8a3d']], y, x));
  }
  // la ville en ruine : deux plans de silhouettes, des antennes, une lumière turquoise qui clignote
  const city = mulberry(21);
  for (const [base, col, hmin, hmax] of [[454, '#2c1230', 10, 40], [466, '#160a1c', 5, 22]]) {
    let x = -4;
    while (x < LW) {
      const w = 8 + Math.floor(city() * 18), h = hmin + Math.floor(city() * (hmax - hmin));
      for (let i = x; i < x + w; i++) {
        // un toit cassé : quelques pixels manquants
        const top = base - h + (city() < 0.25 ? Math.floor(city() * 5) : 0);
        for (let y = top; y < LH; y++) img.set(i, y, col);
      }
      if (city() < 0.3) for (let y = base - h - 9; y < base - h; y++) img.set(x + Math.floor(w / 2), y, col);
      x += w + (city() < 0.3 ? Math.floor(city() * 6) : 0);
    }
  }
  if (Math.floor((t / LOOP) * 8 * 2) % 2 === 0) (img.set(52, 380, '#5ff0e0'), img.set(52, 379, '#5ff0e0', 120));
  // la poussière : passe de gauche à droite, revient au même endroit à la fin de la boucle
  const dust = mulberry(99);
  for (let p = 0; p < 70; p++) {
    const x0 = dust() * LW, y0 = 150 + dust() * 330, k = 1 + Math.floor(dust() * 2), ph = dust();
    const x = (x0 + (t / LOOP) * LW * k) % LW, y = y0 + 3 * Math.sin(2 * Math.PI * (t / LOOP + ph));
    img.set(x, y, '#e8742c', 90 + Math.floor(dust() * 100));
  }
  return img;
}

/** Le fond animé (vidéo 1080×1920, LOOP secondes, boucle parfaite). */
export function backgroundVideo() {
  const f = join(CACHE, 'fond.mp4');
  if (existsSync(f)) return f;
  mkdirSync(CACHE, { recursive: true });
  const n = LOOP * FPS, frames = Buffer.alloc(LW * LH * 3 * n);
  for (let i = 0; i < n; i++) frames.set(background(i / FPS).d, i * LW * LH * 3);
  ffmpeg(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${LW}x${LH}`, '-r', String(FPS), '-i', '-', '-vf', `scale=${W}:${H}:flags=neighbor`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p', f], frames);
  return f;
}

// ---------- l'écran rétro ----------
// Une police de 5 × 7 pour le nom gravé sur le cadre
const GLYPHS = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.###.'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  V: ['#...#', '#...#', '#...#', '#...#', '.#.#.', '.#.#.', '..#..'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
};
function text5x7(img, str, x, y, col, scale = 1) {
  for (const ch of str) {
    (GLYPHS[ch] ?? []).forEach((row, j) => [...row].forEach((c, i) => c === '#' && img.rect(x + i * scale, y + j * scale, scale, scale, col, 255)));
    x += 6 * scale;
  }
}

/** Le cadre de l'écran (PNG 1080×1920, transparent au centre et autour). */
export function bezelPng(label = 'VESPER') {
  const f = join(CACHE, `ecran-${label.replace(/[^A-Z0-9]/gi, '')}.png`);
  if (existsSync(f)) return f;
  mkdirSync(CACHE, { recursive: true });
  // dessiné en pixels de la vidéo (pour les lignes de balayage), par carrés de 4
  const img = new Img(W, H, 4);
  const L = (x, y, w, h, c, a = 255) => img.rect(x * PX, y * PX, w * PX, h * PX, c, a);
  const b = { x: FRAME.bezel.x / PX, y: FRAME.bezel.y / PX, w: FRAME.bezel.w / PX, h: FRAME.bezel.h / PX };
  const s = { x: FRAME.screen.x / PX, y: FRAME.screen.y / PX, w: FRAME.screen.w / PX, h: FRAME.screen.h / PX };
  // le corps, ses coins arrondis, sa lumière (haut, gauche) et son ombre (bas, droite)
  L(b.x, b.y, b.w, b.h, '#0c0812');
  L(b.x + 1, b.y + 1, b.w - 2, b.h - 2, '#2a1f36');
  L(b.x + 1, b.y + 1, b.w - 2, 1, '#4a3a5e');
  L(b.x + 1, b.y + 1, 1, b.h - 2, '#3a2c4a');
  L(b.x + 1, b.y + b.h - 2, b.w - 2, 1, '#17101f');
  L(b.x + b.w - 2, b.y + 1, 1, b.h - 2, '#17101f');
  for (const [cx, cy, dx, dy] of [[b.x, b.y, 1, 1], [b.x + b.w - 1, b.y, -1, 1], [b.x, b.y + b.h - 1, 1, -1], [b.x + b.w - 1, b.y + b.h - 1, -1, -1]]) {
    L(cx, cy, 1, 1, '#000000', 0);
    L(cx + dx, cy, 1, 1, '#000000', 0);
    L(cx, cy + dy, 1, 1, '#000000', 0);
    L(cx + dx, cy + dy, 1, 1, '#0c0812');
  }
  // le creux de l'écran : un liseré sombre, puis la vitre (transparente), avec un léger balayage
  L(s.x - 2, s.y - 2, s.w + 4, s.h + 4, '#17101f');
  L(s.x - 1, s.y - 1, s.w + 2, s.h + 2, '#0c0812');
  img.rect(FRAME.screen.x, FRAME.screen.y, FRAME.screen.w, FRAME.screen.h, '#000000', 0);
  for (let y = FRAME.screen.y + 3; y < FRAME.screen.y + FRAME.screen.h; y += 4) img.rect(FRAME.screen.x, y, FRAME.screen.w, 1, '#000000', 22);
  // le menton : le nom en relief, un trait orange, la diode turquoise
  const cy = s.y + s.h + 4;
  text5x7(img, label, (s.x + 2) * PX, cy * PX + 4, '#0c0812', 4);
  text5x7(img, label, (s.x + 2) * PX, cy * PX, '#c9b48a', 4);
  const lx = s.x + 4 + label.length * 6;
  L(lx, cy + 3, 30, 1, '#ff8a3d');
  L(s.x + s.w - 6, cy + 2, 3, 3, '#5ff0e0');
  L(s.x + s.w - 7, cy + 3, 5, 1, '#5ff0e0', 90);
  ffmpeg(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '-', '-frames:v', '1', f], Buffer.from(img.d));
  return f;
}

// ---------- Pixel, la mascotte, et ses bulles ----------
/** Un sprite du jeu → PNG agrandi `cell` fois ; renvoie le fichier et la hauteur de son dernier pixel plein. */
export function spritePng(sp, name, cell) {
  const f = join(CACHE, `${name}-${cell}.png`);
  const img = new Img(sp.w, sp.h, 4);
  let bottom = 0;
  sp.px.forEach((c, i) => {
    if (!c) return;
    img.set(i % sp.w, Math.floor(i / sp.w), c);
    bottom = Math.max(bottom, Math.floor(i / sp.w) + 1);
  });
  if (!existsSync(f)) (mkdirSync(CACHE, { recursive: true }), png(img, f, cell));
  return { file: f, w: sp.w * cell, h: sp.h * cell, bottom: bottom * cell };
}

const ICONS = {
  '!': ['..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '...#.', '..#..', '.....', '..#..'],
  heart: ['.#.#.', '#####', '#####', '.###.', '..#..', '.....'],
  '…': ['.....', '.....', '.....', '.....', '.....', '#.#.#'],
};
const ICON_COLORS = { '!': '#ff8a3d', '?': '#5ff0e0', heart: '#ff5a6a', '…': '#241a2e' };
/** Une bulle de bande dessinée avec une icône (11 × 10 pixels logiques, agrandis `cell` fois). */
export function bubblePng(kind, cell) {
  const f = join(CACHE, `bulle-${kind === '!' ? 'ex' : kind === '?' ? 'q' : kind === '…' ? 'dots' : kind}-${cell}.png`);
  if (existsSync(f)) return { file: f, w: 11 * cell, h: 10 * cell };
  mkdirSync(CACHE, { recursive: true });
  const img = new Img(11, 10, 4);
  const ink = '#14101c', panel = '#f3e6c8';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 11; x++) {
    const corner = (x === 0 || x === 10) && (y === 0 || y === 7);
    if (corner) continue;
    const edge = x === 0 || x === 10 || y === 0 || y === 7 || ((x === 1 || x === 9) && (y === 1 || y === 6) && false);
    img.set(x, y, edge ? ink : panel);
  }
  // la pointe, vers Pixel en bas à droite
  img.set(7, 7, panel), img.set(8, 7, panel), img.set(7, 8, ink), img.set(8, 8, panel), img.set(9, 8, ink), img.set(8, 9, ink), img.set(9, 7, ink);
  (ICONS[kind] ?? ICONS['!']).forEach((row, j) => [...row].forEach((c, i) => c === '#' && img.set(3 + i, 1 + j, ICON_COLORS[kind] ?? ICON_COLORS['!'])));
  png(img, f, cell);
  return { file: f, w: 11 * cell, h: 10 * cell };
}

// ---------- le format « Pixel par pixel » ----------
/**
 * Dessine un sprite pixel après pixel sur une grille d'éditeur, puis l'anime ; écrit la vidéo (w×h) et son son.
 *   opts : { sprite, alive: [sprites], draw: durée du dessin (s), hold: durée animée (s), cell: taille d'un pixel du sprite }
 * Le son : un petit bip par pixel, plus aigu pour les couleurs claires (une gamme pentatonique).
 */
export function drawVideo(opts, sprites, w, h, video, wav) {
  const sp = sprites[opts.sprite ?? 'dogRight'];
  if (!sp) throw new Error(`sprite inconnu « ${opts.sprite} » (voir tools/clips/sprites.mjs)`);
  const alive = (opts.alive ?? ['dogRight', 'dogRightWalk']).map((n) => sprites[n]).filter(Boolean);
  const lw = w / PX, lh = h / PX;
  const cell = opts.cell ?? 10; // pixels logiques par pixel du sprite
  const gx = Math.round((lw - sp.w * cell) / 2), gy = opts.y ?? Math.round((lh - sp.h * cell) / 2) - 16;
  const T = opts.draw ?? 4, hold = opts.hold ?? 2, dur = T + hold;
  // l'ordre : le contour (les couleurs sombres) d'abord, puis du plus sombre au plus clair, ligne par ligne
  const lum = (c) => { const [r, g, b] = rgb(c); return 0.3 * r + 0.59 * g + 0.11 * b; };
  const pts = sp.px.map((c, i) => c && { c, x: i % sp.w, y: Math.floor(i / sp.w), l: lum(c) }).filter(Boolean);
  pts.sort((a, b) => Math.floor(a.l / 40) - Math.floor(b.l / 40) || a.y - b.y || a.x - b.x);
  // un départ lent, puis de plus en plus vite
  pts.forEach((p, i) => (p.t = 0.25 + (T - 0.45) * Math.pow(i / pts.length, 0.55)));
  const frames = Math.round(dur * FPS);
  const buf = Buffer.alloc(lw * lh * 3 * frames);
  for (let f = 0; f < frames; f++) {
    const t = f / FPS, img = new Img(lw, lh);
    img.rect(0, 0, lw, lh, '#140b22');
    // la grille de l'éditeur
    for (let i = 0; i <= sp.w; i++) img.rect(gx + i * cell, gy, 1, sp.h * cell + 1, '#2a1c3c');
    for (let j = 0; j <= sp.h; j++) img.rect(gx, gy + j * cell, sp.w * cell + 1, 1, '#2a1c3c');
    if (t < T) {
      let last = null;
      for (const p of pts) {
        if (p.t > t) break;
        const pop = t - p.t < 0.07 ? 1 : 0; // le pixel qui vient d'arriver déborde un peu
        img.rect(gx + p.x * cell + 1 - pop, gy + p.y * cell + 1 - pop, cell - 1 + 2 * pop, cell - 1 + 2 * pop, p.c);
        last = p;
      }
      // le curseur turquoise sur le dernier pixel posé
      if (last) {
        const x = gx + last.x * cell, y = gy + last.y * cell;
        for (let i = 0; i <= cell; i++) for (const [a, b] of [[x + i, y], [x + i, y + cell], [x, y + i], [x + cell, y + i]]) img.set(a, b, '#5ff0e0');
      }
    } else {
      // vivant : la grille s'efface, le sprite s'anime (marche), un petit saut au début
      const k = alive[Math.floor((t - T) / 0.22) % alive.length] ?? sp;
      const jump = t - T < 0.3 ? Math.round(Math.sin(((t - T) / 0.3) * Math.PI) * 4) : 0;
      img.rect(0, 0, lw, lh, '#140b22', Math.min(255, Math.round(((t - T) / 0.3) * 255)));
      k.px.forEach((c, i) => c && img.rect(gx + (i % k.w) * cell, gy + Math.floor(i / k.w) * cell - jump, cell, cell, c));
    }
    buf.set(img.d, f * lw * lh * 3);
  }
  ffmpeg(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${lw}x${lh}`, '-r', String(FPS), '-i', '-', '-vf', `scale=${w}:${h}:flags=neighbor`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p', video], buf);
  // le son : un bip carré par pixel, sur une gamme pentatonique selon la clarté de la couleur
  const SR = 48000, n = Math.round(dur * SR), pcm = new Float32Array(n);
  const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98];
  for (const p of pts) {
    const fq = SCALE[Math.min(SCALE.length - 1, Math.floor((p.l / 256) * SCALE.length))];
    const s0 = Math.round(p.t * SR), len = Math.round(0.05 * SR);
    for (let i = 0; i < len && s0 + i < n; i++) pcm[s0 + i] += 0.12 * Math.sign(Math.sin((2 * Math.PI * fq * i) / SR)) * Math.exp(-i / (0.012 * SR));
  }
  const out = Buffer.alloc(44 + n * 4);
  out.write('RIFF', 0), out.writeUInt32LE(36 + n * 4, 4), out.write('WAVEfmt ', 8), out.writeUInt32LE(16, 16), out.writeUInt16LE(1, 20), out.writeUInt16LE(2, 22);
  out.writeUInt32LE(SR, 24), out.writeUInt32LE(SR * 4, 28), out.writeUInt16LE(4, 32), out.writeUInt16LE(16, 34), out.write('data', 36), out.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, pcm[i])) * 32767;
    out.writeInt16LE(v | 0, 44 + i * 4), out.writeInt16LE(v | 0, 46 + i * 4);
  }
  writeFileSync(wav, out);
  return { dur, done: T };
}

// aperçu : node tools/clips/style.mjs → les éléments dans out/.style/<version>/
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(backgroundVideo(), bezelPng());
}
