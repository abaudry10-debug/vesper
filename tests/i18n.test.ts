// Langues : chaque dictionnaire anglais a exactement la forme du français (mêmes clés, mêmes types,
// même nombre de répliques). Un oubli dans une langue fait échouer ce test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deviceLang, num } from '../src/engine/i18n.js';

const SRC = new URL('../src/', import.meta.url).pathname;
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
/** Tous les dossiers lang/ du jeu (moteur et chapitres). */
const LANG_DIRS = walk(SRC).filter((f) => f.endsWith('/lang/fr.ts')).map((f) => f.slice(0, -'/fr.ts'.length));
const OTHER_LANGS = ['en'];

/** Des valeurs d'exemple pour appeler les textes qui prennent des paramètres : on essaie dans l'ordre
 *  jusqu'à trouver des arguments qu'ils acceptent (un nombre d'abord, ou un nom d'abord…). */
const SAMPLE_ARGS = [
  [3, 'X', 'Y', 'Z'],
  ['X', 3, 'Y', 'Z'],
  ['X', true, 'Y', 'Z'],
];
const sampleArgs = (f: (...a: unknown[]) => unknown) => {
  for (const args of SAMPLE_ARGS) {
    try {
      f(...args.slice(0, f.length));
      return args.slice(0, f.length);
    } catch {
      // essayons les suivants
    }
  }
  throw new Error(`aucun argument d'exemple ne convient à ${f.toString().slice(0, 60)}`);
};

function compare(fr: unknown, other: unknown, path: string, problems: string[]) {
  const kind = (v: unknown) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);
  if (kind(fr) !== kind(other)) {
    problems.push(other === undefined ? `${path} : manquant` : `${path} : ${kind(other)} au lieu de ${kind(fr)}`);
    return;
  }
  if (typeof fr === 'string') {
    if (!(other as string).trim() && fr.trim()) problems.push(`${path} : vide`);
  } else if (typeof fr === 'function') {
    const f = other as (...a: unknown[]) => unknown;
    if (f.length !== fr.length) problems.push(`${path} : ${f.length} paramètre(s) au lieu de ${fr.length}`);
    // ce qu'elles renvoient doit avoir la même forme (texte, liste…)
    const args = sampleArgs(fr as (...a: unknown[]) => unknown);
    compare((fr as (...a: unknown[]) => unknown)(...args), f(...args), `${path}()`, problems);
  } else if (Array.isArray(fr)) {
    const o = other as unknown[];
    if (o.length !== fr.length) problems.push(`${path} : ${o.length} élément(s) au lieu de ${fr.length}`);
    fr.forEach((v, i) => compare(v, o[i], `${path}[${i}]`, problems));
  } else if (fr && typeof fr === 'object') {
    const o = other as Record<string, unknown>;
    for (const k of Object.keys(fr)) compare((fr as Record<string, unknown>)[k], o[k], `${path}.${k}`, problems);
    for (const k of Object.keys(o)) if (!(k in fr)) problems.push(`${path}.${k} : en trop (absent du français)`);
  }
}

/** Les textes d'une langue, à plat (pour les vérifications de style). */
function strings(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v);
  else if (typeof v === 'function') {
    const f = v as (...a: unknown[]) => unknown;
    strings(f(...sampleArgs(f)), out);
  }
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => strings(x, out));
  return out;
}

test('il y a des dictionnaires de langue', () => {
  assert.ok(LANG_DIRS.length >= 2, LANG_DIRS.join(', '));
});

for (const dir of LANG_DIRS) {
  const name = relative(SRC, dir);
  for (const l of OTHER_LANGS) {
    test(`${name} : la version « ${l} » a toutes les clés du français`, async () => {
      const fr = (await import(pathToFileURL(join(dir, 'fr.ts')).href)).default;
      const other = (await import(pathToFileURL(join(dir, `${l}.ts`)).href)).default;
      const problems: string[] = [];
      compare(fr, other, l, problems);
      assert.deepEqual(problems, []);
    });
  }
  test(`${name} : l’anglais n’a pas de guillemets français ni d’espace avant la ponctuation`, async () => {
    const en = (await import(pathToFileURL(join(dir, 'en.ts')).href)).default;
    const bad = strings(en).filter((s) => /[«»]|\s[:;!?](\s|$)/.test(s));
    assert.deepEqual(bad, []);
  });
}

test('les nombres suivent le format de la langue', () => {
  assert.equal(num(4211, 0, 'fr'), '4 211');
  assert.equal(num(4211, 0, 'en'), '4,211');
  assert.equal(num(47.2, 1, 'fr'), '47,2');
  assert.equal(num(47.2, 1, 'en'), '47.2');
  assert.equal(num(12, 0, 'en'), '12');
});

test('la langue par défaut est celle de l’appareil, anglais si ce n’est pas du français', () => {
  assert.equal(deviceLang(['fr-FR']), 'fr');
  assert.equal(deviceLang(['fr']), 'fr');
  assert.equal(deviceLang(['en-US']), 'en');
  assert.equal(deviceLang(['de-DE', 'fr-FR']), 'en');
  assert.equal(deviceLang([]), 'en');
});
