#!/usr/bin/env node
// Monte un clip vertical (1080×1920) à partir des scènes filmées par run-scene.mjs.
//
//   node tools/clips/edit.mjs tools/clips/clips/reveil.json [--fresh] [--keep] [--sans-son]
//
// Le fichier du clip dit quelles scènes filmer, quels morceaux garder (début, fin, vitesse,
// cadrage), les textes (accroche, sous-titres) et la fin. Les scènes qui n'ont pas encore été
// filmées le sont d'abord (--fresh : toutes, à nouveau). Une seule commande, donc.
// "hooks": [...] dans le clip : une vidéo par accroche (<nom>-a.mp4, <nom>-b.mp4…), pour comparer.
// --sans-son : en plus, une copie sans piste son (pour poser un son depuis l'appli).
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
const GAP = 12; // l'écart entre les deux moitiés d'un écran partagé

const args = process.argv.slice(2);
const clipFile = args.find((a) => a.endsWith('.json'));
if (!clipFile) {
  console.error('usage : node tools/clips/edit.mjs clip.json [--fresh] [--keep] [--sans-son]');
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
  scenes[key] = { key, dir: out, info: JSON.parse(readFileSync(join(out, 'capture.json'), 'utf8')) };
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
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

/** Le centre du héros (px de la vidéo) au temps t, d'après le suivi de run-scene. */
function heroAt(src, t) {
  const tr = src.info.track ?? [];
  if (!tr.length) return null;
  let i = tr.findIndex((p) => p[0] >= t);
  if (i < 0) i = tr.length - 1;
  const p = tr[i];
  return [p[1] + p[3] / 2, p[2] + p[4] / 2];
}

/**
 * Le cadrage d'une prise dans une boîte bw×bh : la zone à garder, son agrandissement,
 * et, pour "follow", les expressions ffmpeg qui font glisser le cadre avec le héros.
 */
function framing(src, part, bw, bh, from, to) {
  const s = src.info.screen;
  const crop = part.crop ?? 'screen';
  const heroMark = (t) => {
    const hr = src.info.hero?.[part.heroMark ?? part.from];
    if (hr) return [hr.x + hr.w / 2, hr.y + hr.h / 2];
    const first = Object.values(src.info.hero ?? {})[0];
    return heroAt(src, t) ?? (first ? [first.x + first.w / 2, first.y + first.h / 2] : [s.x + s.w / 2, s.y + s.h / 2]);
  };
  if (crop === 'screen') {
    // tout l'écran de jeu, agrandi à la largeur, en gardant les pixels nets ;
    // s'il ne tient pas en hauteur (écran partagé), on garde la bande autour du héros
    const k = bw / s.w;
    const h = even(Math.min(s.h, bh / k));
    const y = h < s.h ? Math.round(clamp(heroMark(from)[1] - h / 2, s.y, s.y + s.h - h)) : s.y;
    return { x: s.x, y, w: even(s.w), h, k };
  }
  if (crop === 'hero' || crop === 'follow') {
    // serré sur le héros (zoom 4 par défaut, 3 quand le cadre le suit)
    const z = part.zoom ?? (crop === 'follow' ? 3 : 4);
    const w = even(bw / z), h = even(bh / z);
    const off = part.heroOffset ?? 0;
    const fit = ([cx, cy]) => [Math.round(clamp(cx - w / 2, s.x, s.x + s.w - w)), Math.round(clamp(cy - h / 2 + off, s.y, s.y + s.h - h))];
    if (crop === 'hero' || !src.info.track?.length) {
      const [x, y] = fit(heroMark(from));
      return { x, y, w, h, k: z };
    }
    // le cadre suit le héros, adouci (moyenne sur `smooth` secondes), un point tous les 0,2 s
    const smooth = part.smooth ?? 0.8, step = 0.2;
    const pts = [];
    for (let t = from; t <= to + 1e-6; t += step) {
      const near = src.info.track.filter((p) => Math.abs(p[0] - t) <= smooth / 2);
      const c = near.length
        ? [near.reduce((a, p) => a + p[1] + p[3] / 2, 0) / near.length, near.reduce((a, p) => a + p[2] + p[4] / 2, 0) / near.length]
        : heroAt(src, t);
      pts.push([t - from, ...fit(c)]);
    }
    // une courbe par morceaux : x0 + Σ pente × clip(t − tᵢ, 0, pas), sans imbrication
    const expr = (j) => {
      let e = String(pts[0][j]);
      for (let i = 1; i < pts.length; i++) {
        const d = pts[i][j] - pts[i - 1][j];
        if (d) e += `+${(d / step).toFixed(2)}*clip(t-${pts[i - 1][0].toFixed(2)},0,${step})`;
      }
      return e;
    };
    return { x: pts[0][1], y: pts[0][2], w, h, k: z, xe: expr(1), ye: expr(2) };
  }
  // un rectangle donné : { x, y, w, h }, agrandi à la largeur
  return { x: crop.x, y: crop.y, w: even(crop.w), h: even(crop.h), k: bw / crop.w };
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

const between = (a, b) => (a !== undefined ? `:enable='between(t,${a.toFixed(3)},${b.toFixed(3)})'` : '');

/** Une bande violette pleine largeur avec du texte centré, entre `a` et `b` secondes. */
function band(text, { y, size, color = CREAM, font = FONT, a, b, max }) {
  // une capitale est plus large qu'une minuscule : on compte large pour les textes en majuscules
  const caps = (String(text).match(/[A-Z]/g) ?? []).length / Math.max(1, String(text).replace(/\s/g, '').length);
  const lines = wrap(text, max ?? Math.floor((W - 120) / (size * (caps > 0.5 ? 0.74 : 0.6))));
  const lh = Math.round(size * 1.28), pad = Math.round(size * 0.55);
  const top = Math.round(y - (lines.length * lh) / 2 - pad);
  const en = between(a, b);
  const f = [`drawbox=x=0:y=${top}:w=iw:h=${lines.length * lh + 2 * pad}:color=${BAND}@0.92:t=fill${en}`];
  lines.forEach((l, i) => {
    f.push(`drawtext=fontfile='${esc(font)}':textfile='${textFile(l)}':fontsize=${size}:fontcolor=${color}:x=(w-text_w)/2:y=${top + pad + i * lh + Math.round((lh - size) / 2)}${en}`);
  });
  return f;
}

/** Le « A » d'Afterglow en pixels orange, centré, en haut à y. */
function pixelA(cell, y, en = '') {
  const A = ['..###..', '.##.##.', '##...##', '##...##', '#######', '##...##', '##...##'];
  const lx = Math.round((W - 7 * cell) / 2);
  const f = [];
  A.forEach((row, j) => [...row].forEach((c, i) => c === '#' && f.push(`drawbox=x=${lx + i * cell}:y=${y + j * cell}:w=${cell}:h=${cell}:color=${ORANGE}:t=fill${en}`)));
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

/** Une prise : une scène, de `from` à `to`, à une vitesse, cadrée dans une boîte bw×bh. */
function take(part, bw, bh) {
  const src = scenes[part.source ?? Object.keys(scenes)[0]];
  if (!src) throw new Error(`scène inconnue « ${part.source} »`);
  const from = time(src, part.from ?? 0), to = time(src, part.to ?? 'end');
  const speed = part.speed ?? 1;
  const fr = framing(src, part, bw, bh, from, to);
  // l'arrondi à un nombre pair peut dépasser la boîte d'un ou deux pixels
  const ow = Math.min(bw - (bw % 2), even(fr.w * fr.k)), oh = Math.min(bh - (bh % 2), even(fr.h * fr.k));
  const py = Math.max(0, Math.round((bh - oh) / 2));
  const cropXY = fr.xe ? `x='${fr.xe}':y='${fr.ye}'` : `x=${fr.x}:y=${fr.y}`;
  const v = [
    `trim=start=${from.toFixed(3)}:end=${to.toFixed(3)}`,
    'setpts=PTS-STARTPTS',
    `crop=w=${fr.w}:h=${fr.h}:${cropXY}`,
    `scale=${ow}:${oh}:flags=neighbor`,
    `pad=${bw}:${bh}:(ow-iw)/2:${py}:color=${BAND}`,
    `setpts=PTS/${speed}`,
    `fps=${FPS}`,
  ];
  const big = bh > H / 2;
  if (part.label) v.push(...band(part.label, { y: big ? 170 : 80, size: big ? 72 : 60, color: ORANGE }));
  return { src, from, to, speed, dur: (to - from) / speed, v, crop: fr.xe ? 'cadre qui suit le héros' : typeof part.crop === 'object' ? 'rectangle' : (part.crop ?? 'screen') };
}

/** Le son d'une prise (ou du silence), étiré à sa vitesse. */
function takeAudio(t, idx, seg) {
  const file = t.src.info.audio && clip.audio !== false && seg.audio !== false ? join(t.src.dir, t.src.info.audio) : null;
  if (!file) return { file: null, a: ['anullsrc=r=48000:cl=stereo'] };
  // le son a commencé à audioOffset secondes de la vidéo : on le recale, puis on coupe pareil
  const delay = Math.max(0, Math.round((t.src.info.audioOffset ?? 0) * 1000 + (clip.audioShift ?? 0) * 1000));
  return {
    file,
    a: [`[${idx}:a]aresample=48000`, `adelay=${delay}:all=1`, 'apad', `atrim=start=${t.from.toFixed(3)}:end=${t.to.toFixed(3)}`, 'asetpts=PTS-STARTPTS', ...atempo(t.speed), `volume=${seg.volume ?? clip.volume ?? 1}`],
  };
}

/** Les textes et effets posés sur un morceau fini (1080×1920) de durée `dur`. */
function overlays(seg, dur, outro) {
  const v = [];
  // l'accroche : gros texte en haut, dès la première image (2,5 s par défaut)
  const hook = typeof seg.hook === 'string' ? { text: seg.hook } : seg.hook;
  if (hook?.text) v.push(...band(hook.text, { y: hook.y ?? 330, size: hook.size ?? 80, max: hook.max ?? 22, a: hook.from ?? 0, b: hook.to ?? Math.min(dur, 2.5) }));
  // les sous-titres : un texte pour tout le morceau, ou une liste { text, from, to } (secondes du morceau)
  const subs = typeof seg.sub === 'string' ? [{ text: seg.sub }] : (seg.subs ?? (seg.sub ? [seg.sub] : []));
  for (const s of subs) {
    v.push(...band(s.text, { y: s.y ?? seg.subY ?? 1480, size: s.size ?? seg.subSize ?? 56, color: s.color === 'orange' ? ORANGE : CREAM, a: s.from ?? 0, b: s.to ?? dur }));
  }
  // un éclair blanc à l'entrée : la coupe se sent
  if (seg.flash) v.push(`fade=t=in:st=0:d=${seg.flash === true ? 0.18 : seg.flash}:color=white`);
  if (seg.fadeIn) v.push(`fade=t=in:st=0:d=${seg.fadeIn}`);
  if (seg.fadeOut) v.push(`fade=t=out:st=${(dur - seg.fadeOut).toFixed(3)}:d=${seg.fadeOut}`);
  // la fin courte, posée sur les dernières secondes de l'image au lieu d'une carte à part
  if (outro) {
    const en = between(Math.max(0, dur - (outro.duration ?? 2)), dur + 1);
    const y0 = outro.y ?? 1340;
    v.push(`drawbox=x=0:y=${y0}:w=iw:h=${outro.slogan ? 470 : 410}:color=${BAND}@0.94:t=fill${en}`);
    v.push(...pixelA(14, y0 + 40, en));
    v.push(`drawtext=fontfile='${esc(PIXEL_FONT)}':textfile='${textFile(outro.title ?? 'VESPER')}':fontsize=120:fontcolor=${CREAM}:x=(w-text_w)/2:y=${y0 + 150}${en}`);
    if (outro.slogan) v.push(`drawtext=fontfile='${esc(FONT)}':textfile='${textFile(outro.slogan)}':fontsize=44:fontcolor=${CREAM}:x=(w-text_w)/2:y=${y0 + 290}${en}`);
    v.push(`drawtext=fontfile='${esc(FONT)}':textfile='${textFile(outro.handle ?? '@afterglowstudiodev')}':fontsize=44:fontcolor=${TEAL}:x=(w-text_w)/2:y=${y0 + (outro.slogan ? 370 : 310)}${en}`);
  }
  return v;
}

/** Un carton : un texte seul sur fond violet (« 3 minutes earlier ») ou blanc. */
function card(seg, i, outro) {
  const dur = seg.duration ?? 1;
  const bg = seg.color === 'white' ? 'white' : BAND;
  const size = seg.size ?? 84, lh = Math.round(size * 1.28);
  const f = ['null'];
  const lines = wrap(seg.card, 18);
  lines.forEach((l, j) =>
    f.push(`drawtext=fontfile='${esc(FONT)}':textfile='${textFile(l)}':fontsize=${size}:fontcolor=${seg.textColor === 'orange' ? ORANGE : CREAM}:x=(w-text_w)/2:y=${Math.round(H / 2 - (lines.length * lh) / 2 + j * lh)}`),
  );
  f.push(...overlays(seg, dur, outro));
  const out = join(work, `seg${i}.mp4`);
  ffmpeg(['-f', 'lavfi', '-i', `color=c=${bg}:s=${W}x${H}:r=${FPS}:d=${dur}`, '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-filter_complex', `[0:v]${f.join(',')}[v]`, '-map', '[v]', '-map', '1:a', '-t', String(dur), ...ENC, out]);
  console.log(`  morceau ${i + 1} : carton « ${seg.card} » (${dur} s)`);
  return out;
}

function segment(seg, i, outro) {
  if (seg.card !== undefined) return card(seg, i, outro);
  const out = join(work, `seg${i}.mp4`);
  const hold = seg.hold ?? 0; // l'image figée à la fin (s)
  const freeze = hold ? [`tpad=stop_mode=clone:stop_duration=${hold}`] : [];

  if (seg.split) {
    // écran partagé : deux prises l'une au-dessus de l'autre, le son de l'une des deux
    const bh = (H - GAP) / 2;
    const [ta, tb] = seg.split.map((p) => take(p, W, bh));
    const dur = (seg.duration ?? Math.min(ta.dur, tb.dur)) + hold;
    const au = takeAudio((seg.audioFrom ?? 1) ? tb : ta, 2, seg);
    const inputs = ['-i', join(ta.src.dir, 'video.webm'), '-i', join(tb.src.dir, 'video.webm'), ...(au.file ? ['-i', au.file] : [])];
    const fc = [
      `[0:v]${ta.v.join(',')},pad=${W}:${bh + GAP}:0:0:color=${BAND}[top]`,
      `[1:v]${tb.v.join(',')}[bot]`,
      `[top][bot]${['vstack', ...freeze, ...overlays(seg, dur, outro)].join(',')}[v]`,
      `${au.a.join(',')},apad[a]`,
    ].join(';');
    ffmpeg([...inputs, '-filter_complex', fc, '-map', '[v]', '-map', '[a]', '-t', dur.toFixed(3), ...ENC, out]);
    console.log(`  morceau ${i + 1} : écran partagé, ${ta.src.key} en haut, ${tb.src.key} en bas (${dur.toFixed(1)} s)`);
    return out;
  }

  const t = take(seg, W, H);
  const dur = t.dur + hold;
  const au = takeAudio(t, 1, seg);
  const a = [...au.a, 'apad'];
  if (seg.fadeIn) a.push(`afade=t=in:st=0:d=${seg.fadeIn}`);
  if (seg.fadeOut) a.push(`afade=t=out:st=${(dur - seg.fadeOut).toFixed(3)}:d=${seg.fadeOut}`);
  const inputs = ['-i', join(t.src.dir, 'video.webm'), ...(au.file ? ['-i', au.file] : [])];
  const fc = `[0:v]${[...t.v, ...freeze, ...overlays(seg, dur, outro)].join(',')}[v];${a.join(',')}[a]`;
  ffmpeg([...inputs, '-filter_complex', fc, '-map', '[v]', '-map', '[a]', '-t', dur.toFixed(3), ...ENC, out]);
  console.log(`  morceau ${i + 1} : ${seg.source ?? ''} ${t.from.toFixed(2)} → ${t.to.toFixed(2)} s, ×${t.speed}, ${t.crop} (${dur.toFixed(1)} s)`);
  return out;
}

/** La carte de fin : le « A » orange en pixels, VESPER, le slogan, @afterglowstudiodev. */
function endCard(c) {
  const dur = c.duration ?? 3;
  const cell = 26, ly = 560;
  const f = [...pixelA(cell, ly)];
  f.push(`drawtext=fontfile='${esc(PIXEL_FONT)}':textfile='${textFile(c.title ?? 'VESPER')}':fontsize=170:fontcolor=${CREAM}:x=(w-text_w)/2:y=${ly + 7 * cell + 90}`);
  const slogan = wrap(c.slogan ?? '', 34);
  slogan.forEach((l, i) => f.push(`drawtext=fontfile='${esc(FONT)}':textfile='${textFile(l)}':fontsize=54:fontcolor=${CREAM}:x=(w-text_w)/2:y=${ly + 7 * cell + 330 + i * 72}`));
  f.push(`drawtext=fontfile='${esc(FONT)}':textfile='${textFile(c.handle ?? '@afterglowstudiodev')}':fontsize=48:fontcolor=${TEAL}:x=(w-text_w)/2:y=${ly + 7 * cell + 360 + slogan.length * 72 + 40}`);
  f.push('fade=t=in:st=0:d=0.4');
  const out = join(work, 'end.mp4');
  ffmpeg(['-f', 'lavfi', '-i', `color=c=${BAND}:s=${W}x${H}:r=${FPS}:d=${dur}`, '-f', 'lavfi', '-i', `anullsrc=r=48000:cl=stereo`, '-filter_complex', `[0:v]${f.join(',')}[v]`, '-map', '[v]', '-map', '1:a', '-t', String(dur), ...ENC, out]);
  console.log(`  carte de fin (${dur} s)`);
  return out;
}

/** Monte une version du clip ; `hook` remplace l'accroche du premier morceau qui en a une. */
function build(file, hook) {
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  mkdirSync(dirname(file), { recursive: true });
  const segs = (clip.segments ?? []).map((s) => ({ ...s }));
  if (hook !== undefined && segs.length) {
    const first = segs.find((s) => s.hook !== undefined) ?? segs[0];
    first.hook = first.hook && typeof first.hook === 'object' ? { ...first.hook, text: hook } : hook;
  }
  const ec = clip.endCard ?? {};
  // "style": "overlay" : la fin est posée sur le dernier morceau ; sinon, une carte à part
  const outro = ec !== false && ec.style === 'overlay' ? ec : null;
  const parts = segs.map((s, i) => segment(s, i, i === segs.length - 1 ? outro : null));
  if (ec !== false && !outro) parts.push(endCard(ec));
  const list = join(work, 'list.txt');
  writeFileSync(list, parts.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
  ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', file]);
  if (args.includes('--sans-son')) ffmpeg(['-i', file, '-c:v', 'copy', '-an', '-movflags', '+faststart', file.replace(/\.mp4$/, '-sans-son.mp4')]);
  if (!args.includes('--keep')) rmSync(work, { recursive: true, force: true });
  console.log(`→ ${file}`);
}

const hooks = clip.hooks ?? [];
if (!hooks.length) {
  console.log(`Montage de « ${name} »`);
  build(output);
} else {
  hooks.forEach((h, i) => {
    const letter = String.fromCharCode(97 + i);
    console.log(`Montage de « ${name} », accroche ${letter} : « ${h} »`);
    build(output.replace(/\.mp4$/, `-${letter}.mp4`), h);
  });
}
