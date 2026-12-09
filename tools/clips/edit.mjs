#!/usr/bin/env node
// Monte un clip vertical (1080×1920) à partir des scènes filmées par run-scene.mjs.
//
//   node tools/clips/edit.mjs tools/clips/clips/reveil.json [--fresh]
//
// Le fichier du clip dit quelles scènes filmer, quels morceaux garder (début, fin, vitesse,
// cadrage), les sous-titres et la carte de fin. Les scènes qui n'ont pas encore été filmées
// le sont d'abord (--fresh : toutes, à nouveau). Une seule commande, donc.
// Sortie : H.264 + AAC (CRF 20, preset veryfast), dans tools/clips/out/<nom du clip>.mp4.
// La forme d'un clip est décrite dans tools/clips/README.md.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const W = 1080, H = 1920, FPS = 30;
const BAND = '0x140B22'; // le violet sombre des bandes de texte
const ORANGE = '0xFF8A3D', CREAM = '0xF2E9DC', TEAL = '0x5FF0E0';

const args = process.argv.slice(2);
const clipFile = args.find((a) => a.endsWith('.json'));
if (!clipFile) {
  console.error('usage : node tools/clips/edit.mjs clip.json [--fresh]');
  process.exit(1);
}
const clipDir = dirname(resolve(clipFile));
const clip = JSON.parse(readFileSync(clipFile, 'utf8'));
const name = clip.name ?? basename(clipFile, '.json');
const output = resolve(clip.output ? resolve(clipDir, clip.output) : join(HERE, 'out', `${name}.mp4`));
const work = join(HERE, 'out', `.${name}-work`);

function run(cmd, a, quiet = true) {
  const r = spawnSync(cmd, a, { stdio: quiet ? ['ignore', 'ignore', 'pipe'] : 'inherit', encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(`échec : ${cmd} ${a.join(' ')}\n${r.stderr ?? ''}`.slice(-4000));
    process.exit(1);
  }
}
const ffmpeg = (a) => run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]);

// ---------- une police lisible ----------
const FONT_CANDIDATES = [
  clip.font && resolve(clipDir, clip.font),
  '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
  '/Library/Fonts/Arial Bold.ttf',
  'C:/Windows/Fonts/arialbd.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
].filter(Boolean);
const FONT = FONT_CANDIDATES.find((f) => existsSync(f));
// la police du jeu, pour « VESPER » sur la carte de fin (sinon, la police lisible)
const PIXEL_FONT = [join(ROOT, 'fonts/VT323-Regular.ttf')].find((f) => existsSync(f)) ?? FONT;
if (!FONT) {
  console.error('Aucune police trouvée : indiquez "font": "chemin/vers/police.ttf" dans le clip.');
  process.exit(1);
}
// drawtext veut des chemins avec les « : » et « \ » protégés
const esc = (p) => p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");

// ---------- les scènes : filmées si besoin ----------
const scenes = {};
for (const [key, file] of Object.entries(clip.scenes ?? {})) {
  const sceneFile = resolve(clipDir, file);
  const out = join(HERE, 'out', `${name}-${key}`);
  if (args.includes('--fresh') || !existsSync(join(out, 'capture.json'))) {
    console.log(`Scène « ${key} » : on filme…`);
    run('node', [join(HERE, 'run-scene.mjs'), sceneFile, '--out', out, '--name', `${name}-${key}`], false);
  }
  scenes[key] = { dir: out, info: JSON.parse(readFileSync(join(out, 'capture.json'), 'utf8')) };
}

/** Un temps : un nombre de secondes, ou un repère (« porte », « porte+1.5 », « end-2 »). */
function time(src, t) {
  if (typeof t === 'number') return t;
  const m = /^([^+-]+)([+-][\d.]+)?$/.exec(String(t).trim());
  const base = m && src.info.marks[m[1]];
  if (base === undefined) throw new Error(`repère inconnu « ${t} » (repères : ${Object.keys(src.info.marks).join(', ')})`);
  return base + Number(m[2] ?? 0);
}
const even = (n) => Math.max(2, Math.round(n / 2) * 2);

/** Le cadrage : la zone à garder dans la vidéo, et sa taille une fois agrandie. */
function framing(src, seg) {
  const s = src.info.screen;
  const crop = seg.crop ?? 'screen';
  if (crop === 'screen') {
    // tout l'écran de jeu, sans la manette, agrandi ×2 (540 px → 1080) en gardant les pixels nets
    const k = W / s.w;
    return { x: s.x, y: s.y, w: even(s.w), h: even(Math.min(s.h, H / k)), k };
  }
  if (crop === 'hero') {
    // serré sur le héros : 270×476 agrandi ×4 par défaut (seg.zoom pour changer)
    const z = seg.zoom ?? 4;
    const w = even(W / z), h = even(Math.min(1904, H) / z);
    const hr = src.info.hero[seg.heroMark ?? seg.from] ?? Object.values(src.info.hero)[0];
    const cx = hr ? hr.x + hr.w / 2 : s.x + s.w / 2, cy = hr ? hr.y + hr.h / 2 : s.y + s.h / 2;
    const x = Math.round(Math.min(Math.max(cx - w / 2, s.x), s.x + s.w - w));
    const y = Math.round(Math.min(Math.max(cy - h / 2 + (seg.heroOffset ?? 0), s.y), s.y + s.h - h));
    return { x, y, w, h, k: z };
  }
  // un rectangle donné : { x, y, w, h }, agrandi à la largeur
  return { x: crop.x, y: crop.y, w: even(crop.w), h: even(crop.h), k: W / crop.w };
}

/** Coupe un texte en lignes d'environ `max` caractères. */
function wrap(text, max) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      if (line && (line + ' ' + word).length > max) {
        out.push(line);
        line = word;
      } else line = line ? line + ' ' + word : word;
    }
    out.push(line);
  }
  return out;
}

let textN = 0;
/** Écrit un texte dans un fichier (drawtext le lit tel quel : pas de souci d'échappement). */
function textFile(t) {
  const f = join(work, `t${textN++}.txt`);
  writeFileSync(f, t);
  return esc(f);
}

/** Une bande violette pleine largeur avec du texte centré, entre `a` et `b` secondes. */
function band(text, { y, size, color = CREAM, font = FONT, a, b, max }) {
  const lines = wrap(text, max ?? Math.floor((W - 120) / (size * 0.56)));
  const lh = Math.round(size * 1.28), pad = Math.round(size * 0.55);
  const top = Math.round(y - (lines.length * lh) / 2 - pad);
  const en = a !== undefined ? `:enable='between(t,${a.toFixed(3)},${b.toFixed(3)})'` : '';
  const f = [`drawbox=x=0:y=${top}:w=iw:h=${lines.length * lh + 2 * pad}:color=${BAND}@0.92:t=fill${en}`];
  lines.forEach((l, i) => {
    f.push(`drawtext=fontfile='${esc(font)}':textfile='${textFile(l)}':fontsize=${size}:fontcolor=${color}:x=(w-text_w)/2:y=${top + pad + i * lh + Math.round((lh - size) / 2)}${en}`);
  });
  return f;
}

/** atempo n'accepte que 0.5 à 2 par étage : on enchaîne. */
function atempo(speed) {
  const f = [];
  let s = speed;
  while (s > 2) (f.push('atempo=2'), (s /= 2));
  while (s < 0.5) (f.push('atempo=0.5'), (s /= 0.5));
  f.push(`atempo=${s.toFixed(4)}`);
  return f;
}

const ENC = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2'];

function segment(seg, i) {
  const src = scenes[seg.source ?? Object.keys(scenes)[0]];
  if (!src) throw new Error(`segment ${i + 1} : scène inconnue « ${seg.source} »`);
  const from = time(src, seg.from ?? 0), to = time(src, seg.to ?? 'end');
  const speed = seg.speed ?? 1;
  const dur = (to - from) / speed;
  const fr = framing(src, seg);
  const ow = even(fr.w * fr.k), oh = even(fr.h * fr.k);
  const py = Math.round((H - oh) / 2);
  const v = [
    `trim=start=${from.toFixed(3)}:end=${to.toFixed(3)}`,
    'setpts=PTS-STARTPTS',
    `crop=${fr.w}:${fr.h}:${fr.x}:${fr.y}`,
    `scale=${ow}:${oh}:flags=neighbor`,
    `pad=${W}:${H}:(ow-iw)/2:${py}:color=${BAND}`,
    `setpts=PTS/${speed}`,
    `fps=${FPS}`,
  ];
  // les sous-titres : un texte pour tout le morceau, ou une liste { text, from, to } (secondes du morceau)
  const subs = typeof seg.sub === 'string' ? [{ text: seg.sub }] : (seg.subs ?? (seg.sub ? [seg.sub] : []));
  for (const s of subs) v.push(...band(s.text, { y: seg.subY ?? 1480, size: seg.subSize ?? 56, a: s.from ?? 0, b: s.to ?? dur }));
  if (seg.label) v.push(...band(seg.label, { y: 200, size: 72, color: ORANGE }));
  if (seg.fadeIn) v.push(`fade=t=in:st=0:d=${seg.fadeIn}`);
  if (seg.fadeOut) v.push(`fade=t=out:st=${(dur - seg.fadeOut).toFixed(3)}:d=${seg.fadeOut}`);

  const audioFile = src.info.audio && clip.audio !== false && seg.audio !== false ? join(src.dir, src.info.audio) : null;
  let a;
  if (audioFile) {
    // le son a commencé à audioOffset secondes de la vidéo : on le recale, puis on coupe pareil
    const delay = Math.max(0, Math.round((src.info.audioOffset ?? 0) * 1000 + (clip.audioShift ?? 0) * 1000));
    a = [`[1:a]aresample=48000`, `adelay=${delay}:all=1`, 'apad', `atrim=start=${from.toFixed(3)}:end=${to.toFixed(3)}`, 'asetpts=PTS-STARTPTS', ...atempo(speed), `volume=${seg.volume ?? clip.volume ?? 1}`];
    if (seg.fadeIn) a.push(`afade=t=in:st=0:d=${seg.fadeIn}`);
    if (seg.fadeOut) a.push(`afade=t=out:st=${(dur - seg.fadeOut).toFixed(3)}:d=${seg.fadeOut}`);
  } else a = [`anullsrc=r=48000:cl=stereo`, `atrim=0:${dur.toFixed(3)}`];
  const out = join(work, `seg${i}.mp4`);
  const inputs = ['-i', join(src.dir, 'video.webm'), ...(audioFile ? ['-i', audioFile] : [])];
  const fc = `[0:v]${v.join(',')}[v];${a.join(',')}[a]`;
  ffmpeg([...inputs, '-filter_complex', fc, '-map', '[v]', '-map', '[a]', '-t', dur.toFixed(3), ...ENC, out]);
  console.log(`  morceau ${i + 1} : ${seg.source ?? ''} ${from.toFixed(2)} → ${to.toFixed(2)} s, ×${speed}, ${seg.crop === 'hero' ? 'serré sur le héros' : 'écran'} (${dur.toFixed(1)} s)`);
  return out;
}

/** La carte de fin : le « A » orange en pixels, VESPER, le slogan, @afterglowstudiodev. */
function endCard(card) {
  const dur = card.duration ?? 3;
  const A = ['..###..', '.##.##.', '##...##', '##...##', '#######', '##...##', '##...##'];
  const cell = 26, lx = Math.round((W - 7 * cell) / 2), ly = 560;
  const f = [];
  A.forEach((row, y) => [...row].forEach((c, x) => c === '#' && f.push(`drawbox=x=${lx + x * cell}:y=${ly + y * cell}:w=${cell}:h=${cell}:color=${ORANGE}:t=fill`)));
  f.push(`drawtext=fontfile='${esc(PIXEL_FONT)}':textfile='${textFile(card.title ?? 'VESPER')}':fontsize=170:fontcolor=${CREAM}:x=(w-text_w)/2:y=${ly + 7 * cell + 90}`);
  const slogan = wrap(card.slogan ?? '', 34);
  slogan.forEach((l, i) => f.push(`drawtext=fontfile='${esc(FONT)}':textfile='${textFile(l)}':fontsize=54:fontcolor=${CREAM}:x=(w-text_w)/2:y=${ly + 7 * cell + 330 + i * 72}`));
  f.push(`drawtext=fontfile='${esc(FONT)}':textfile='${textFile(card.handle ?? '@afterglowstudiodev')}':fontsize=48:fontcolor=${TEAL}:x=(w-text_w)/2:y=${ly + 7 * cell + 360 + slogan.length * 72 + 40}`);
  f.push('fade=t=in:st=0:d=0.4');
  const out = join(work, 'end.mp4');
  ffmpeg(['-f', 'lavfi', '-i', `color=c=${BAND}:s=${W}x${H}:r=${FPS}:d=${dur}`, '-f', 'lavfi', '-i', `anullsrc=r=48000:cl=stereo`, '-filter_complex', `[0:v]${f.join(',')}[v]`, '-map', '[v]', '-map', '1:a', '-t', String(dur), ...ENC, out]);
  console.log(`  carte de fin (${dur} s)`);
  return out;
}

rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
mkdirSync(dirname(output), { recursive: true });
console.log(`Montage de « ${name} »`);
const parts = (clip.segments ?? []).map(segment);
if (clip.endCard !== false) parts.push(endCard(clip.endCard ?? {}));
const list = join(work, 'list.txt');
writeFileSync(list, parts.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', output]);
if (!args.includes('--keep')) rmSync(work, { recursive: true, force: true });
console.log(`→ ${output}`);
