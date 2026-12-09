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
// --zones : en plus, <nom>-zones.png, une planche d'images avec les zones que TikTok et Instagram cachent.
// Sous-titres animés mot à mot, effets d'impact (punch, shake, ramp), bruitages synthétisés, son
// calé à −14 LUFS, et vérification des zones sûres : voir tools/clips/README.md.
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
// les couleurs pour les sous-titres ASS (&HAABBGGRR)
const ASS = { cream: '&H00DCE9F2&', orange: '&H003D8AFF&', teal: '&H00E0F05F&', band: '&H00220B14&' };
// Les zones sûres (1080×1920) : ce que l'interface de TikTok et d'Instagram Reels ne cache pas.
// En haut les onglets, en bas la légende et le nom, à droite les boutons (j'aime, commentaires, partage).
const SAFE = { top: 210, bottom: 1500, left: 60, right: 940, buttonsFrom: 700 };
// le volume visé : celui des réseaux (TikTok, Reels, Shorts normalisent autour de −14 LUFS)
const LUFS = -14;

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

/** Comme wrap, mais en équilibrant les lignes (pas de mot seul sur la dernière). */
function balanced(text, max) {
  const n = wrap(text, max).length;
  for (let w = Math.ceil(String(text).length / n); w < max; w++) if (wrap(text, w).length <= n) return wrap(text, w);
  return wrap(text, max);
}

let textN = 0;
/** Écrit un texte dans un fichier (drawtext le lit tel quel : pas de souci d'échappement). */
function textFile(t) {
  const f = join(work, `t${textN++}.txt`);
  writeFileSync(f, t);
  return esc(f);
}

// pendant un montage : le morceau en cours, son début dans la vidéo finale, ce qu'on y a posé
const ctx = { seg: 0, t0: 0, zones: [], sfx: [] };
/** Note un texte posé à l'écran (pour vérifier les zones sûres), en secondes du morceau. */
function zone(what, box, a, b) {
  ctx.zones.push({ seg: ctx.seg, what, ...box, a: ctx.t0 + a, b: ctx.t0 + b, t: ctx.t0 + (a + b) / 2 });
}
/** Un bruitage au temps t (secondes du morceau). */
function sfx(kind, t, vol = 1) {
  ctx.sfx.push({ kind, t: Math.max(0, ctx.t0 + t), vol });
}

const between = (a, b) => (a !== undefined ? `:enable='between(t,${a.toFixed(3)},${b.toFixed(3)})'` : '');

/** Une bande violette pleine largeur avec du texte centré, entre `a` et `b` secondes. */
function band(text, { y, size, color = CREAM, font = FONT, a, b, max }) {
  // une capitale est plus large qu'une minuscule : on compte large pour les textes en majuscules
  const caps = (String(text).match(/[A-Z]/g) ?? []).length / Math.max(1, String(text).replace(/\s/g, '').length);
  const lines = balanced(text, max ?? Math.floor((SAFE.right - SAFE.left - 40) / (size * (caps > 0.5 ? 0.74 : 0.6))));
  const lh = Math.round(size * 1.28), pad = Math.round(size * 0.55);
  const top = Math.round(y - (lines.length * lh) / 2 - pad);
  const en = between(a, b);
  const tw = Math.max(...lines.map((l) => l.length)) * size * (caps > 0.5 ? 0.74 : 0.6);
  zone(String(text).replace(/\n/g, ' '), { x0: W / 2 - tw / 2, x1: W / 2 + tw / 2, y0: top + pad, y1: top + pad + lines.length * lh }, a ?? 0, b ?? a ?? 0);
  const f = [`drawbox=x=0:y=${top}:w=iw:h=${lines.length * lh + 2 * pad}:color=${BAND}@0.92:t=fill${en}`];
  lines.forEach((l, i) => {
    f.push(`drawtext=fontfile='${esc(font)}':textfile='${textFile(l)}':fontsize=${size}:fontcolor=${color}:x=(w-text_w)/2:y=${top + pad + i * lh + Math.round((lh - size) / 2)}${en}`);
  });
  return f;
}

// ---------- les sous-titres animés : mot à mot, dans la police du jeu ----------
// Le texte arrive par petits groupes (deux lignes au plus) ; chaque mot apparaît à son tour, en orange,
// avec un petit rebond, puis redevient crème. *mot* : un mot clé, qui reste orange (et rebondit plus fort).
const CAP_FONT = existsSync(join(ROOT, 'fonts/VT323-Regular.ttf')) ? { name: 'VT323', dir: join(ROOT, 'fonts'), em: 0.4 } : { name: 'DejaVu Sans', dir: null, em: 0.6 };
let assN = 0;

/** Les mots, et leurs groupes à l'écran : lignes de `max` caractères, deux lignes, coupure après un point. */
function chunks(text, max) {
  const words = String(text).replace(/\n/g, ' ').split(/\s+/).filter(Boolean).map((w) => {
    const key = /^\*.+\*[.,!?…:;]*$/.test(w);
    return { text: key ? w.replace(/\*/g, '') : w, key };
  });
  const out = [];
  let cur = { lines: [[]] };
  const lineLen = (l) => l.reduce((n, w) => n + w.text.length + 1, -1);
  for (const w of words) {
    let line = cur.lines[cur.lines.length - 1];
    if (line.length && lineLen([...line, w]) > max) {
      if (cur.lines.length === 2) (out.push(cur), (cur = { lines: [[]] }));
      else cur.lines.push([]);
      line = cur.lines[cur.lines.length - 1];
    }
    line.push(w);
    const n = cur.lines.flat().length;
    // un groupe se termine sur une fin de phrase, ou après une virgule s'il a déjà trois mots
    if (/[.!?…]$/.test(w.text) || (/[,;:]$/.test(w.text) && n >= 3)) (out.push(cur), (cur = { lines: [[]] }));
  }
  if (cur.lines.flat().length) out.push(cur);
  return out;
}

/** Les sous-titres animés d'un morceau : un fichier .ass, et le filtre qui le pose. */
function captions(subs, dur, seg) {
  const size = seg.capSize ?? clip.capSize ?? 120;
  const max = Math.floor((SAFE.right - SAFE.left - 80) / (size * CAP_FONT.em));
  const events = [];
  const t = (x) => {
    const cs = Math.max(0, Math.round(x * 100));
    return `${Math.floor(cs / 360000)}:${String(Math.floor(cs / 6000) % 60).padStart(2, '0')}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
  };
  for (const sub of subs) {
    const a = sub.from ?? 0, b = Math.min(sub.to ?? dur, dur);
    const y = sub.y ?? seg.subY ?? clip.capY ?? 1330;
    const groups = chunks(sub.text, max);
    const words = groups.flatMap((g) => g.lines.flat());
    // un rythme de lecture : un peu plus pour un mot long, une pause après une ponctuation
    const natural = words.map((w) => 0.16 + 0.055 * w.text.length + (/[.,!?…;:]$/.test(w.text) ? 0.22 : 0));
    const total = natural.reduce((x, y2) => x + y2, 0);
    const room = Math.max(0.2, b - a - 0.35);
    const k = Math.min(1.35, room / total);
    let at = a + 0.06;
    const starts = natural.map((n) => ((at += n * k), at - n * k));
    let wi = 0;
    groups.forEach((g, gi) => {
      const gw = g.lines.flat();
      const first = wi;
      const end = gi < groups.length - 1 ? starts[first + gw.length] : b;
      const lw = Math.max(...g.lines.map((l) => l.reduce((n, w) => n + w.text.length + 1, -1)));
      zone(gw.map((w) => w.text).join(' '), { x0: W / 2 - (lw * size * CAP_FONT.em) / 2 - 10, x1: W / 2 + (lw * size * CAP_FONT.em) / 2 + 10, y0: y - (g.lines.length * size * 1.05) / 2, y1: y + (g.lines.length * size * 1.05) / 2 }, starts[first], end);
      gw.forEach((cur, j) => {
        const s0 = starts[first + j], s1 = j < gw.length - 1 ? starts[first + j + 1] : end;
        let wn = 0;
        const body = g.lines
          .map((l) =>
            l
              .map((w) => {
                const n = wn++;
                const base = w.key || sub.color === 'orange' ? ASS.orange : ASS.cream;
                if (n > j) return `{\\alpha&HFF&}${w.text}`;
                if (n < j) return `{\\alpha&H00&\\c${base}\\fscx100\\fscy100}${w.text}`;
                const pop = w.key ? 135 : 118;
                return `{\\alpha&H00&\\c${w.key ? ASS.teal : ASS.orange}\\fscx${pop}\\fscy${pop}\\t(0,120,\\fscx100\\fscy100)}${w.text}`;
              })
              .join(' '),
          )
          .join('\\N');
        events.push(`Dialogue: 0,${t(s0)},${t(s1)},Cap,,0,0,0,,{\\an5\\pos(${W / 2},${y})}${body}`);
      });
      wi += gw.length;
      if (seg.capTick ?? clip.capTick) sfx('tick', starts[first], 0.5);
    });
  }
  const f = join(work, `cap${assN++}.ass`);
  writeFileSync(
    f,
    `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,${CAP_FONT.name},${size},${ASS.cream},${ASS.cream},${ASS.band},${ASS.band},${CAP_FONT.name === 'VT323' ? 0 : 1},0,0,0,100,100,2,0,1,${Math.round(size / 16)},${Math.round(size / 22)},5,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events.join('\n')}
`,
  );
  return `ass=filename='${esc(f)}'${CAP_FONT.dir ? `:fontsdir='${esc(CAP_FONT.dir)}'` : ''}`;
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
function take(part, bw, bh, oy = 0) {
  const src = scenes[part.source ?? Object.keys(scenes)[0]];
  if (!src) throw new Error(`scène inconnue « ${part.source} »`);
  const from = time(src, part.from ?? 0), to = time(src, part.to ?? 'end');
  const speed = part.speed ?? 1;
  // "ramp": [{ "to": repère, "speed": n }, …] : plusieurs vitesses dans la même prise, sans coupe
  // (le dernier morceau va jusqu'à "to" ; par défaut, la vitesse du morceau)
  const pieces = [];
  if (part.ramp) {
    let p0 = from;
    for (const r of part.ramp) {
      const p1 = Math.min(to, r.to === undefined ? to : time(src, r.to));
      if (p1 > p0) pieces.push({ a: p0, b: p1, speed: r.speed ?? speed });
      p0 = Math.max(p0, p1);
    }
    if (to > p0) pieces.push({ a: p0, b: to, speed });
  } else pieces.push({ a: from, b: to, speed });
  /** Un temps de la scène → secondes du morceau monté (vitesses comprises). */
  const local = (x) => pieces.reduce((n, p) => n + clamp(x - p.a, 0, p.b - p.a) / p.speed, 0);
  const dur = local(to);
  // les temps relatifs de la prise : la courbe de setpts (morceaux de pente 1/vitesse)
  const pts = pieces.length === 1 ? `PTS/${speed}` : `(${pieces.map((p) => `clip(T-${(p.a - from).toFixed(3)},0,${(p.b - p.a).toFixed(3)})/${p.speed}`).join('+')})/TB`;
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
    `setpts='${pts}'`,
    `fps=${FPS}`,
  ];
  // l'étiquette (« DAY 1 ») : en haut de l'image ; dans un écran partagé, de part et d'autre du séparateur
  const big = bh > H / 2;
  if (part.label) {
    const ly = big ? 270 : oy ? 80 : bh - 80;
    v.push(...band(part.label, { y: ly, size: big ? 72 : 60, color: ORANGE }));
    const z = ctx.zones[ctx.zones.length - 1];
    z.y0 += oy;
    z.y1 += oy;
    // visible tout le morceau (pour l'aperçu, une image du milieu : pas l'éclair de l'entrée)
    Object.assign(z, { a: ctx.t0, b: ctx.t0 + dur, t: ctx.t0 + dur / 2 });
  }
  return { src, from, to, speed, pieces, local, dur, v, crop: fr.xe ? 'cadre qui suit le héros' : typeof part.crop === 'object' ? 'rectangle' : (part.crop ?? 'screen') };
}

/** Le son d'une prise (ou du silence), étiré à sa vitesse. */
function takeAudio(t, idx, seg) {
  const file = t.src.info.audio && clip.audio !== false && seg.audio !== false ? join(t.src.dir, t.src.info.audio) : null;
  if (!file) return { file: null, a: ['anullsrc=r=48000:cl=stereo'] };
  // le son a commencé à audioOffset secondes de la vidéo : on le recale, puis on coupe pareil
  const delay = Math.max(0, Math.round((t.src.info.audioOffset ?? 0) * 1000 + (clip.audioShift ?? 0) * 1000));
  const vol = `volume=${seg.volume ?? clip.volume ?? 1}`;
  const head = [`[${idx}:a]aresample=48000`, `adelay=${delay}:all=1`, 'apad'];
  const cut = (p) => [`atrim=start=${p.a.toFixed(3)}:end=${p.b.toFixed(3)}`, 'asetpts=PTS-STARTPTS', ...atempo(p.speed)];
  if (t.pieces.length === 1) return { file, a: [...head, ...cut(t.pieces[0]), vol] };
  // une rampe : chaque morceau à sa vitesse, puis bout à bout
  const n = t.pieces.length, id = `r${idx}`;
  const graph = [
    `${head.join(',')},asplit=${n}${t.pieces.map((_, i) => `[${id}s${i}]`).join('')}`,
    ...t.pieces.map((p, i) => `[${id}s${i}]${cut(p).join(',')}[${id}c${i}]`),
    `${t.pieces.map((_, i) => `[${id}c${i}]`).join('')}concat=n=${n}:v=0:a=1`,
  ].join(';');
  return { file, a: [graph, vol] };
}

/**
 * Les effets d'impact, sur l'image entière (1080×1920), avant les textes :
 *   "punch": [{ "at": repère ou secondes, "zoom": 1.3, "dur": 0.5, "y": 960 }] : un zoom sec, pixels nets ;
 *   "shake": [{ "at", "dur": 0.35, "amp": 14 }] : la caméra tremble et se calme.
 * `at` est un repère de la scène (« reveille+0.2 ») ou des secondes du morceau. Chacun a son bruitage.
 * Renvoie des lignes de filter_complex, de [inp] à [out].
 */
function effects(seg, tk, inp, out) {
  const at = (x) => (typeof x === 'number' ? x : tk ? tk.local(time(tk.src, x)) : 0);
  const list = (v) => (v === true ? [{}] : Array.isArray(v) ? v : v ? [v] : []);
  const g = [];
  let cur = inp, n = 0;
  const next = () => `fx${ctx.seg}_${n++}`;
  for (const p of list(seg.punch)) {
    const a = at(p.at ?? 0), b = a + (p.dur ?? 0.5), z = p.zoom ?? 1.3;
    const cw = even(W / z), ch = even(H / z);
    const cy = p.y ?? H / 2, cx = p.x ?? W / 2;
    const x = Math.round(clamp(cx - cw / 2, 0, W - cw)), y = Math.round(clamp(cy - ch / 2, 0, H - ch));
    const A = next(), B = next(), Z = next(), o = next();
    g.push(`[${cur}]split=2[${A}][${B}]`, `[${B}]crop=${cw}:${ch}:${x}:${y},scale=${W}:${H}:flags=neighbor[${Z}]`, `[${A}][${Z}]overlay=0:0:enable='between(t,${a.toFixed(3)},${b.toFixed(3)})'[${o}]`);
    cur = o;
    if (p.sound !== false) sfx('boom', a, p.volume ?? 1);
  }
  const shakes = list(seg.shake);
  if (shakes.length) {
    const amp = Math.max(...shakes.map((s) => s.amp ?? 14));
    const term = (f) =>
      shakes
        .map((s) => {
          const a = at(s.at ?? 0), d = s.dur ?? 0.35, A2 = s.amp ?? 14;
          return `${A2}*${f}(t*${f === 'sin' ? 71 : 53})*between(t,${a.toFixed(3)},${(a + d).toFixed(3)})*(1-(t-${a.toFixed(3)})/${d})`;
        })
        .join('+');
    const o = next();
    g.push(`[${cur}]pad=${W + 2 * amp}:${H + 2 * amp}:${amp}:${amp}:color=${BAND},crop=${W}:${H}:x='${amp}+${term('sin')}':y='${amp}+${term('cos')}'[${o}]`);
    cur = o;
    for (const sh of shakes) if (sh.sound !== false && !list(seg.punch).some((p) => Math.abs(at(p.at ?? 0) - at(sh.at ?? 0)) < 0.1)) sfx('boom', at(sh.at ?? 0), (sh.volume ?? 1) * 0.8);
  }
  g.push(`[${cur}]null[${out}]`);
  return g;
}

/** Les textes et effets posés sur un morceau fini (1080×1920) de durée `dur`. */
function overlays(seg, dur, outro) {
  const v = [];
  // l'accroche : gros texte en haut, dès la première image (2,5 s par défaut)
  const hook = typeof seg.hook === 'string' ? { text: seg.hook } : seg.hook;
  if (hook?.text) {
    v.push(...band(hook.text, { y: hook.y ?? 400, size: hook.size ?? 80, max: hook.max, a: hook.from ?? 0, b: hook.to ?? Math.min(dur, 2.5) }));
    sfx('pop', hook.from ?? 0, 0.8);
  }
  // les sous-titres : un texte pour tout le morceau, ou une liste { text, from, to } (secondes du morceau) ;
  // animés mot à mot (par défaut), ou "captions": "static" pour l'ancienne bande fixe
  const subs = (typeof seg.sub === 'string' ? [{ text: seg.sub }] : (seg.subs ?? (seg.sub ? [seg.sub] : []))).map((x) => ({ ...x }));
  // la fin posée sur l'image : les sous-titres s'arrêtent avant elle
  if (outro) for (const x of subs) x.to = Math.min(x.to ?? dur, dur - (outro.duration ?? 2));
  const animated = (seg.captions ?? clip.captions ?? 'animated') === 'animated';
  if (!animated) {
    for (const x of subs) v.push(...band(x.text, { y: x.y ?? seg.subY ?? 1400, size: x.size ?? seg.subSize ?? 56, color: x.color === 'orange' ? ORANGE : CREAM, a: x.from ?? 0, b: x.to ?? dur }));
  }
  // un éclair blanc à l'entrée : la coupe se sent (et s'entend)
  if (seg.flash) {
    v.push(`fade=t=in:st=0:d=${seg.flash === true ? 0.18 : seg.flash}:color=white`);
    sfx('whoosh', -0.12, 0.7);
  }
  if (seg.fadeIn) v.push(`fade=t=in:st=0:d=${seg.fadeIn}`);
  if (seg.fadeOut) v.push(`fade=t=out:st=${(dur - seg.fadeOut).toFixed(3)}:d=${seg.fadeOut}`);
  // la fin courte, posée sur les dernières secondes de l'image au lieu d'une carte à part
  if (outro) {
    const t0 = Math.max(0, dur - (outro.duration ?? 2));
    const en = between(t0, dur + 1);
    const y0 = outro.y ?? 1060;
    sfx('chime', t0, 0.7);
    zone('carte de fin', { x0: W / 2 - 300, x1: W / 2 + 300, y0: y0 + 40, y1: y0 + (outro.slogan ? 420 : 360) }, t0, dur);
    v.push(`drawbox=x=0:y=${y0}:w=iw:h=${outro.slogan ? 470 : 410}:color=${BAND}@0.94:t=fill${en}`);
    v.push(...pixelA(14, y0 + 40, en));
    v.push(`drawtext=fontfile='${esc(PIXEL_FONT)}':textfile='${textFile(outro.title ?? 'VESPER')}':fontsize=120:fontcolor=${CREAM}:x=(w-text_w)/2:y=${y0 + 150}${en}`);
    if (outro.slogan) v.push(`drawtext=fontfile='${esc(FONT)}':textfile='${textFile(outro.slogan)}':fontsize=44:fontcolor=${CREAM}:x=(w-text_w)/2:y=${y0 + 290}${en}`);
    v.push(`drawtext=fontfile='${esc(FONT)}':textfile='${textFile(outro.handle ?? '@afterglowstudiodev')}':fontsize=44:fontcolor=${TEAL}:x=(w-text_w)/2:y=${y0 + (outro.slogan ? 370 : 310)}${en}`);
  }
  // les sous-titres animés passent par-dessus tout le reste
  if (animated && subs.length) v.push(captions(subs, dur, seg));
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
  zone(seg.card, { x0: W / 2 - 400, x1: W / 2 + 400, y0: H / 2 - (lines.length * lh) / 2, y1: H / 2 + (lines.length * lh) / 2 }, 0, dur);
  if (seg.sound !== false) sfx('whoosh', -0.1, 0.6);
  f.push(...overlays(seg, dur, outro));
  const out = join(work, `seg${i}.mp4`);
  const fc = [`[0:v]${f.join(',')}[c]`, ...effects(seg, null, 'c', 'v')].join(';');
  ffmpeg(['-f', 'lavfi', '-i', `color=c=${bg}:s=${W}x${H}:r=${FPS}:d=${dur}`, '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-filter_complex', fc, '-map', '[v]', '-map', '1:a', '-t', String(dur), ...ENC, out]);
  console.log(`  morceau ${i + 1} : carton « ${seg.card} » (${dur} s)`);
  return { file: out, dur };
}

function segment(seg, i, outro) {
  if (seg.card !== undefined) return card(seg, i, outro);
  const out = join(work, `seg${i}.mp4`);
  const hold = seg.hold ?? 0; // l'image figée à la fin (s)
  const freeze = hold ? [`tpad=stop_mode=clone:stop_duration=${hold}`] : [];

  if (seg.split) {
    // écran partagé : deux prises l'une au-dessus de l'autre, le son de l'une des deux
    const bh = (H - GAP) / 2;
    const [ta, tb] = seg.split.map((p, k) => take(p, W, bh, k ? bh + GAP : 0));
    const dur = (seg.duration ?? Math.min(ta.dur, tb.dur)) + hold;
    const au = takeAudio((seg.audioFrom ?? 1) ? tb : ta, 2, seg);
    const inputs = ['-i', join(ta.src.dir, 'video.webm'), '-i', join(tb.src.dir, 'video.webm'), ...(au.file ? ['-i', au.file] : [])];
    const fc = [
      `[0:v]${ta.v.join(',')},pad=${W}:${bh + GAP}:0:0:color=${BAND}[top]`,
      `[1:v]${tb.v.join(',')}[bot]`,
      `[top][bot]${['vstack', ...freeze].join(',')}[st]`,
      ...effects(seg, tb, 'st', 'fx'),
      `[fx]${['null', ...overlays(seg, dur, outro)].join(',')}[v]`,
      `${au.a.join(',')},apad[a]`,
    ].join(';');
    ffmpeg([...inputs, '-filter_complex', fc, '-map', '[v]', '-map', '[a]', '-t', dur.toFixed(3), ...ENC, out]);
    console.log(`  morceau ${i + 1} : écran partagé, ${ta.src.key} en haut, ${tb.src.key} en bas (${dur.toFixed(1)} s)`);
    return { file: out, dur };
  }

  const t = take(seg, W, H);
  const dur = t.dur + hold;
  const au = takeAudio(t, 1, seg);
  const a = [...au.a, 'apad'];
  if (seg.fadeIn) a.push(`afade=t=in:st=0:d=${seg.fadeIn}`);
  if (seg.fadeOut) a.push(`afade=t=out:st=${(dur - seg.fadeOut).toFixed(3)}:d=${seg.fadeOut}`);
  const inputs = ['-i', join(t.src.dir, 'video.webm'), ...(au.file ? ['-i', au.file] : [])];
  const fc = [`[0:v]${[...t.v, ...freeze].join(',')}[st]`, ...effects(seg, t, 'st', 'fx'), `[fx]${['null', ...overlays(seg, dur, outro)].join(',')}[v]`, `${a.join(',')}[a]`].join(';');
  ffmpeg([...inputs, '-filter_complex', fc, '-map', '[v]', '-map', '[a]', '-t', dur.toFixed(3), ...ENC, out]);
  const speeds = t.pieces.length > 1 ? t.pieces.map((p) => `×${p.speed}`).join('→') : `×${t.speed}`;
  console.log(`  morceau ${i + 1} : ${seg.source ?? ''} ${t.from.toFixed(2)} → ${t.to.toFixed(2)} s, ${speeds}, ${t.crop} (${dur.toFixed(1)} s)`);
  return { file: out, dur };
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
  sfx('chime', 0.1, 0.7);
  const out = join(work, 'end.mp4');
  ffmpeg(['-f', 'lavfi', '-i', `color=c=${BAND}:s=${W}x${H}:r=${FPS}:d=${dur}`, '-f', 'lavfi', '-i', `anullsrc=r=48000:cl=stereo`, '-filter_complex', `[0:v]${f.join(',')}[v]`, '-map', '[v]', '-map', '1:a', '-t', String(dur), ...ENC, out]);
  console.log(`  carte de fin (${dur} s)`);
  return { file: out, dur };
}

// ---------- le son final : bruitages, musique, volume des réseaux ----------
// Les bruitages sont synthétisés (aucun fichier, aucun droit) : un « pop » rétro pour l'accroche,
// un souffle sur les coupes, un coup sourd pour les impacts, deux notes 8 bits pour la fin.
const SFX = {
  pop: { d: 0.2, e: "0.35*sgn(sin(2*PI*(520+900*(1-exp(-t*30)))*t))*exp(-t*16)" },
  tick: { d: 0.08, e: "0.25*sgn(sin(2*PI*1400*t))*exp(-t*60)" },
  boom: { d: 0.7, e: "0.9*sin(2*PI*(48+110*exp(-t*16))*t)*exp(-t*6)+0.25*sin(2*PI*31*t)*exp(-t*4)" },
  chime: { d: 0.75, e: "0.22*sgn(sin(2*PI*988*t))*exp(-t*10)*lt(t,0.11)+0.22*sgn(sin(2*PI*1319*t))*exp(-(t-0.11)*5)*gte(t,0.11)" },
};
function sfxFile(kind) {
  const f = join(work, `sfx-${kind}.wav`);
  if (existsSync(f)) return f;
  if (kind === 'whoosh') {
    // un souffle : du bruit rose filtré, qui monte puis retombe
    ffmpeg(['-f', 'lavfi', '-i', 'anoisesrc=d=0.5:c=pink:a=0.7:r=48000', '-af', 'highpass=f=300,lowpass=f=4500,afade=t=in:d=0.32:curve=exp,afade=t=out:st=0.32:d=0.18,volume=0.9,aformat=channel_layouts=stereo', f]);
  } else {
    const x = SFX[kind];
    ffmpeg(['-f', 'lavfi', '-i', `aevalsrc='${x.e}':s=48000:d=${x.d}`, '-af', 'aformat=channel_layouts=stereo', f]);
  }
  return f;
}

/** Mélange le son du montage, les bruitages et la musique, puis le cale à −14 LUFS (deux passes). */
function finishAudio(joined, total) {
  const inputs = ['-i', joined];
  const fc = [];
  const mus = typeof clip.music === 'string' ? { file: clip.music } : clip.music;
  // avec une musique, le son du jeu passe en dessous
  fc.push(`[0:a]volume=${mus ? (mus.gameVolume ?? 0.4) : 1}[g]`);
  const mix = ['[g]'];
  const on = clip.sfx !== false;
  const sv = (typeof clip.sfx === 'object' ? clip.sfx.volume : undefined) ?? 1;
  if (on)
    ctx.sfx.forEach((e, i) => {
      inputs.push('-i', sfxFile(e.kind));
      const ms = Math.round(e.t * 1000);
      fc.push(`[${inputs.length / 2 - 1}:a]adelay=${ms}|${ms},volume=${(e.vol * sv).toFixed(2)}[e${i}]`);
      mix.push(`[e${i}]`);
    });
  if (mus) {
    inputs.push('-stream_loop', '-1', '-i', resolve(clipDir, mus.file));
    const idx = inputs.filter((x) => x === '-i').length - 1;
    fc.push(`[${idx}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=start=${mus.from ?? 0}:duration=${total.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.3,afade=t=out:st=${Math.max(0, total - 1.2).toFixed(3)}:d=1.2,volume=${mus.volume ?? 0.8}[m]`);
    mix.push('[m]');
  }
  fc.push(`${mix.join('')}amix=inputs=${mix.length}:duration=first:normalize=0,alimiter=limit=0.95[mix]`);
  const wav = join(work, 'mix.wav');
  ffmpeg([...inputs, '-filter_complex', fc.join(';'), '-map', '[mix]', '-ar', '48000', wav]);
  // passe 1 : mesurer ; passe 2 : corriger, linéairement (le son garde ses nuances)
  const target = clip.lufs ?? LUFS;
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', wav, '-af', `loudnorm=I=${target}:TP=-1:LRA=11:print_format=json`, '-f', 'null', '-'], { encoding: 'utf8' });
  const m = JSON.parse(r.stderr.slice(r.stderr.lastIndexOf('{'), r.stderr.lastIndexOf('}') + 1));
  const out = join(work, 'mix-norm.wav');
  ffmpeg(['-i', wav, '-af', `loudnorm=I=${target}:TP=-1:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=48000,lowpass=f=15000:poles=2,alimiter=limit=0.75:level=false:attack=2:release=60,alimiter=limit=0.75:level=false:attack=1:release=30`, out]);
  return { file: out, before: Number(m.input_i), sounds: on ? ctx.sfx.length : 0 };
}

/** La crête vraie (dBTP) d'un fichier. */
function truePeak(file) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /True peak:\s*Peak:\s*(-?[\d.]+|-inf)/.exec(r.stderr);
  return m && m[1] !== '-inf' ? Number(m[1]) : -99;
}

// ---------- les zones sûres ----------
function checkZones(file) {
  const bad = ctx.zones.filter((z) => z.y0 < SAFE.top || z.y1 > SAFE.bottom || z.x0 < SAFE.left || (z.x1 > SAFE.right && z.y1 > SAFE.buttonsFrom));
  for (const z of bad) {
    const where = [z.y0 < SAFE.top && 'en haut (onglets)', z.y1 > SAFE.bottom && 'en bas (légende)', z.x0 < SAFE.left && 'à gauche', z.x1 > SAFE.right && z.y1 > SAFE.buttonsFrom && 'à droite (boutons)'].filter(Boolean);
    console.log(`  ⚠ zone sûre : morceau ${z.seg + 1}, « ${z.what.slice(0, 40)} » déborde ${where.join(' et ')}`);
  }
  // deux textes à l'écran en même temps, l'un sur l'autre
  const over = [];
  ctx.zones.forEach((p, i) =>
    ctx.zones.slice(i + 1).forEach((q) => {
      if (p.a < q.b - 0.05 && q.a < p.b - 0.05 && p.y0 < q.y1 && q.y0 < p.y1 && p.x0 < q.x1 && q.x0 < p.x1 && p.what !== q.what) over.push([p, q]);
    }),
  );
  for (const [p, q] of over) console.log(`  ⚠ textes superposés : « ${p.what.slice(0, 30)} » et « ${q.what.slice(0, 30)} » (morceau ${p.seg + 1})`);
  if (!bad.length && !over.length) console.log(`  zones sûres : ${ctx.zones.length} textes, tous lisibles sur TikTok et Reels, aucun l'un sur l'autre`);
  if (!args.includes('--zones')) return;
  // une planche : une image par texte posé, avec les zones cachées en rouge
  const times = [...new Set(ctx.zones.map((z) => Math.round(z.t * FPS)))].sort((x, y) => x - y);
  const cols = 4, rows = Math.ceil(times.length / cols);
  const red = 'color=0xFF2040@0.35:t=fill';
  const vf = [
    `select='${times.map((n) => `eq(n,${n})`).join('+')}'`,
    `drawbox=x=0:y=0:w=iw:h=${SAFE.top}:${red}`,
    `drawbox=x=0:y=${SAFE.bottom}:w=iw:h=${H - SAFE.bottom}:${red}`,
    `drawbox=x=${SAFE.right}:y=${SAFE.buttonsFrom}:w=${W - SAFE.right}:h=${SAFE.bottom - SAFE.buttonsFrom}:${red}`,
    `drawbox=x=0:y=${SAFE.top}:w=${SAFE.left}:h=${SAFE.bottom - SAFE.top}:${red}`,
    'scale=360:640',
    `tile=${cols}x${rows}:padding=8:color=white`,
  ].join(',');
  const png = file.replace(/\.mp4$/, '-zones.png');
  ffmpeg(['-i', file, '-vf', vf, '-frames:v', '1', '-fps_mode', 'passthrough', png]);
  console.log(`  aperçu des zones : ${png}`);
}

/** Monte une version du clip ; `hook` remplace l'accroche du premier morceau qui en a une. */
function build(file, hook) {
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  mkdirSync(dirname(file), { recursive: true });
  ctx.zones = [];
  ctx.sfx = [];
  ctx.t0 = 0;
  const segs = (clip.segments ?? []).map((s) => ({ ...s }));
  if (hook !== undefined && segs.length) {
    const first = segs.find((s) => s.hook !== undefined) ?? segs[0];
    first.hook = first.hook && typeof first.hook === 'object' ? { ...first.hook, text: hook } : hook;
  }
  const ec = clip.endCard ?? {};
  // "style": "overlay" : la fin est posée sur le dernier morceau ; sinon, une carte à part
  const outro = ec !== false && ec.style === 'overlay' ? ec : null;
  const parts = [];
  segs.forEach((s, i) => {
    ctx.seg = i;
    const r = segment(s, i, i === segs.length - 1 ? outro : null);
    parts.push(r.file);
    ctx.t0 += r.dur;
  });
  if (ec !== false && !outro) {
    ctx.seg = segs.length;
    const r = endCard(ec);
    parts.push(r.file);
    ctx.t0 += r.dur;
  }
  const list = join(work, 'list.txt');
  writeFileSync(list, parts.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
  const joined = join(work, 'joined.mp4');
  ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', joined]);
  const au = finishAudio(joined, ctx.t0);
  const mux = (gain) => ffmpeg(['-i', joined, '-i', au.file, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', ...(gain ? ['-af', `volume=${gain.toFixed(2)}dB`] : []), '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', '-movflags', '+faststart', file]);
  mux(0);
  // l'encodage AAC peut faire dépasser les crêtes : on mesure le fichier fini, et on corrige une fois si besoin
  let peak = truePeak(file);
  if (peak > -1) {
    mux(-1.2 - peak);
    peak = truePeak(file);
  }
  console.log(`  son : ${au.sounds} bruitages, ${au.before.toFixed(1)} → ${clip.lufs ?? LUFS} LUFS, crêtes ${peak.toFixed(1)} dB`);
  if (args.includes('--sans-son')) ffmpeg(['-i', file, '-c:v', 'copy', '-an', '-movflags', '+faststart', file.replace(/\.mp4$/, '-sans-son.mp4')]);
  checkZones(file);
  if (!args.includes('--keep')) rmSync(work, { recursive: true, force: true });
  console.log(`→ ${file} (${ctx.t0.toFixed(1)} s)`);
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
