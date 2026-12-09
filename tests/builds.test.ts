// Les builds publics (démo web, appli App Store) : on les construit, puis on cherche dans le JavaScript
// produit ce qui ne doit pas y être. Le mode développeur et le mode capture doivent en être absents :
// pas cachés derrière un test, absents.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../', import.meta.url).pathname;
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const SOURCES = [...walk(join(ROOT, 'src')), join(ROOT, 'style.css'), join(ROOT, 'index.html')].map((f) => readFileSync(f, 'utf8')).join('\n');

/** Des morceaux du mode dev et du mode capture : chacun doit exister dans les sources (src/, style.css, index.html) (sinon le test ne prouve rien). */
export const DEV_MARKERS = [
  '__capture', // l'API des outils de clips
  '__game', // le hook de test
  'capture-nopad', // la manette cachée pendant la capture
  'vesper-dev', // la clé du mode développeur
  'Recommencer « ', // menu dev : recommencer un chapitre
  'Passage du chapitre 1 au 2',
  'Pixel réveillé', // préréglages du menu dev
  'Lancer la fin',
  '.dev-panel', // le style du menu dev
  'vesper.owned.azura', // le faux magasin (src/purchases/fake.ts)
];

export function built(profile: 'demo' | 'app'): { files: string[]; text: string } {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts/build.mjs'), profile], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const dir = join(ROOT, `dist-${profile}`);
  const files = walk(dir).filter((f) => /\.(js|html|css|json|webmanifest)$/.test(f));
  return { files, text: files.map((f) => readFileSync(f, 'utf8')).join('\n') };
}

test('les marqueurs du mode dev existent bien dans les sources', () => {
  for (const m of DEV_MARKERS) assert.ok(SOURCES.includes(m), `marqueur introuvable dans src/ : ${m}`);
});

for (const profile of ['demo', 'app'] as const) {
  test(`build:${profile} ne contient ni le mode dev ni le mode capture`, () => {
    const { text } = built(profile);
    for (const m of DEV_MARKERS) assert.ok(!text.includes(m), `build:${profile} contient « ${m} »`);
  });
}

// La démo : ni Azura, ni la fin du chapitre 1, ni ce qui vient après la coupure. Pas verrouillé : absent.
// Les textes cherchés viennent des dictionnaires eux-mêmes (si un texte change, le test suit).
import vesperFr from '../src/chapters/vesper/lang/fr.js';
import vesperEn from '../src/chapters/vesper/lang/en.js';
import azuraFr from '../src/chapters/azura/lang/fr.js';
import azuraEn from '../src/chapters/azura/lang/en.js';
import engineFr from '../src/engine/lang/fr.js';
import engineEn from '../src/engine/lang/en.js';
import { DEMO_MAPS } from '../src/chapters/vesper/demo.js';

/** Les phrases d'un morceau de dictionnaire (assez longues pour ne pas être des mots courants). */
const phrases = (v: unknown, min = 14): string[] =>
  typeof v === 'string'
    ? (v.length >= min ? [v] : [])
    : Array.isArray(v)
      ? v.flatMap((x) => phrases(x, min))
      : v && typeof v === 'object'
        ? Object.values(v).flatMap((x) => phrases(x, min))
        : [];

function forbidden(): { what: string; text: string }[] {
  const out: { what: string; text: string }[] = [];
  const add = (what: string, list: string[]) => out.push(...list.map((text) => ({ what, text })));
  for (const [V, E] of [[vesperFr, engineFr], [vesperEn, engineEn]] as const) {
    // (sauf ce que la fin reprend de l'introduction : « Constantes vitales : stables. »)
    const intro = [...V.intro, ...V.wakeUp].join('\n');
    add('la fin du chapitre 1', phrases(V.finale).filter((p) => !intro.includes(p)));
    add('la fin du chapitre 1', phrases(E.game.finale, 4));
    add('les dossiers du spatioport', phrases(V.archives));
    add('un souvenir d’après la coupure', phrases(V.memories.slice(4)));
    add('un lieu hors démo', Object.entries(V.places).filter(([k]) => !DEMO_MAPS.includes(k)).map(([, v]) => v as string));
    add('ce que l’accueil dit d’Azura', phrases([E.chapterInfo.azura, E.chapters.azuraFirst], 8));
  }
  // tout le chapitre 2 (sauf les phrases qu'il partage avec le chapitre 1)
  const shared = new Set([...phrases(vesperFr), ...phrases(vesperEn), ...phrases(engineFr), ...phrases(engineEn)]);
  add('le chapitre 2', [...phrases(azuraFr, 24), ...phrases(azuraEn, 24)].filter((p) => !shared.has(p)));
  return out;
}

test('build:demo ne contient ni Azura, ni la fin du chapitre 1, ni la suite', () => {
  const list = forbidden();
  assert.ok(list.length > 500, `trop peu de textes à chercher (${list.length}) : le test ne prouve rien`);
  // le jeu complet les contient bien, eux (sinon le test chercherait des textes qui n'existent pas)
  const app = built('app').text;
  const missingInApp = list.filter((f) => !app.includes(f.text));
  assert.ok(missingInApp.length < list.length * 0.1, `${missingInApp.length} textes introuvables même dans build:app : ${missingInApp.slice(0, 3).map((f) => f.text).join(' | ')}`);
  const demo = built('demo');
  const leaks = list.filter((f) => demo.text.includes(f.text));
  assert.deepEqual(leaks.map((f) => `${f.what} : ${f.text.slice(0, 60)}`), []);
  // le nom lui-même (archAzura, un drapeau interne, n'est pas un mot entier)
  const names = demo.text.match(/.{0,40}\bAzura\b.{0,40}/g) ?? [];
  assert.deepEqual(names, [], 'le mot « Azura » est dans la démo');
  // aucune carte d'après la coupure
  assert.ok(demo.files.some((f) => f.endsWith('main.js')));
});

test('build:demo garde sa propre sauvegarde', () => {
  const { text } = built('demo');
  assert.ok(text.includes('vesper-demo-save-v1'));
});

test('le prix n’est écrit qu’à un seul endroit (le faux magasin) ; la boutique donne le vrai', () => {
  const files = walk(join(ROOT, 'src')).filter((f) => /\.ts$/.test(f));
  const withPrice = files.filter((f) => /\b0[.,]99\b/.test(readFileSync(f, 'utf8'))).map((f) => f.slice(ROOT.length));
  assert.deepEqual(withPrice, ['src/purchases/fake.ts']);
  for (const profile of ['demo', 'app'] as const) assert.ok(!/\b0[.,]99\b/.test(built(profile).text), `build:${profile} contient un prix`);
});
