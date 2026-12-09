// Garde-fou : le texte affiché vit dans les dossiers lang/. Ce test relève les chaînes du code qui
// ressemblent à du français (accents, guillemets « », apostrophe ’) hors de ces dossiers.
// Les commentaires ne comptent pas. Quelques exceptions, listées plus bas : le menu développeur
// (resté en français), et les noms de lieux écrits dans les cartes comme simple repère.
// Si ce test échoue : déplacer le texte dans le lang/fr.ts et le lang/en.ts de la partie concernée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import vesperFr from '../src/chapters/vesper/lang/fr.js';
import azuraFr from '../src/chapters/azura/lang/fr.js';

const SRC = new URL('../src/', import.meta.url).pathname;
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

/** Fichiers réservés au développement : leurs textes restent en français. */
const DEV_FILES = new Set(['engine/dev.ts', 'chapters/azura/parcours.ts']);
/** Chaînes tolérées : [fichier, début de la chaîne]. */
const ALLOWED: [string, RegExp][] = [
  // menu développeur : raccourcis et « recommencer un chapitre »
  ['main.ts', /^(Chapitre \d · |Passage du chapitre|Recommencer « )/],
  ['chapters/vesper/index.ts', /^(Pixel réveillé|Lac asséché|Hélios rallumé|Capsule prête)/],
  // le nom de la langue, écrit dans sa langue (menu)
  ['engine/i18n.ts', /^Français$/],
  // erreur de programmation, jamais vue par le joueur
  ['engine/chapter.ts', /^Aucun chapitre chargé/],
];

/** Le nom écrit dans une carte n'est qu'un repère : l'affichage passe par lang/ (places). */
const PLACES = new Set([...Object.values(vesperFr.places), ...Object.values(azuraFr.places)]);

const FRENCH = /[éèêàùâîôûçœ«»’]/i;

/** Les littéraux de chaîne d'un fichier TS (sans les commentaires), avec leur ligne. */
function literals(src: string): { line: number; text: string }[] {
  const out: { line: number; text: string }[] = [];
  let i = 0;
  const line = (p: number) => src.slice(0, p).split('\n').length;
  while (i < src.length) {
    const c = src[i];
    if (src.startsWith('//', i)) {
      const j = src.indexOf('\n', i);
      i = j < 0 ? src.length : j;
    } else if (src.startsWith('/*', i)) {
      const j = src.indexOf('*/', i);
      i = j < 0 ? src.length : j + 2;
    } else if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      let depth = 0;
      while (j < src.length) {
        if (src[j] === '\\') j += 2;
        else if (c === '`' && src.startsWith('${', j)) (depth++, (j += 2));
        else if (c === '`' && depth && src[j] === '}') (depth--, j++);
        else if (src[j] === c && !depth) break;
        else j++;
      }
      out.push({ line: line(i), text: src.slice(i + 1, j) });
      i = j + 1;
    } else if (c === '/' && /[=(,:!&|?;{}[]\s*$/.test(src.slice(Math.max(0, i - 3), i))) {
      // une expression régulière littérale : on la saute
      const m = /^\/(?:\\.|\[[^\]]*\]|[^/\\\n])+\/[gimsuy]*/.exec(src.slice(i));
      i += m ? m[0].length : 1;
    } else i++;
  }
  return out;
}

test('aucun texte en français hors des dossiers lang/', () => {
  const found: string[] = [];
  for (const file of walk(SRC).filter((f) => f.endsWith('.ts') && !f.includes('/lang/'))) {
    const rel = relative(SRC, file);
    if (DEV_FILES.has(rel)) continue;
    for (const { line, text } of literals(readFileSync(file, 'utf8'))) {
      if (!FRENCH.test(text)) continue;
      if (ALLOWED.some(([f, re]) => f === rel && re.test(text))) continue;
      if (rel.endsWith('/maps.ts') && PLACES.has(text)) continue;
      found.push(`${rel}:${line} : ${text.slice(0, 80)}`);
    }
  }
  assert.deepEqual(found, [], `Textes à déplacer dans lang/ :\n${found.join('\n')}`);
});
