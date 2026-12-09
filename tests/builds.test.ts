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
