// build:demo et build:app : le jeu en un seul fichier JavaScript (esbuild), avec le bon profil.
//
//   node scripts/build.mjs demo   → dist-demo/  (la démo web publique)
//   node scripts/build.mjs app    → dist-app/   (l'appli App Store, emballée par Capacitor)
//
// build:dev reste la compilation tsc habituelle (npm run build), avec tous les outils.
// Ici, src/profile/index.ts est remplacé par src/profile/<profil>.ts : ce que le profil n'importe pas
// (mode dev, mode capture…) n'entre pas dans le fichier produit.
import { build } from 'esbuild';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { demoManifest, pruneSource, pruneTexts } from './demo-prune.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// demo-test : le contenu de la démo avec le mode capture, pour la vérifier (jamais publié)
const PROFILES = ['demo', 'app', 'demo-test'];
const profile = process.argv[2];
if (!PROFILES.includes(profile)) {
  console.error(`usage : node scripts/build.mjs ${PROFILES.join('|')}`);
  process.exit(1);
}
const out = join(ROOT, `dist-${profile}`);

/** Les remplacements de modules du profil : « tel module » → « tel autre fichier ». */
const SWAPS = {
  'src/profile/index.ts': `src/profile/${profile}.ts`,
  // la démo : la fin du chapitre 1 est remplacée par un module vide
  ...(profile.startsWith('demo') ? { 'src/chapters/vesper/ending.ts': 'src/chapters/vesper/ending.demo.ts' } : {}),
};
/** Les dictionnaires de textes que la démo élague. */
const LANG_FILES = ['src/engine/lang/fr.ts', 'src/engine/lang/en.ts', 'src/chapters/vesper/lang/fr.ts', 'src/chapters/vesper/lang/en.ts'];
const manifest = profile.startsWith('demo') ? demoManifest(ROOT) : null;
const rel = (f) => f.slice(ROOT.length + 1).replace(/\\/g, '/');
/** La démo : les listes du chapitre 1 réduites, et les textes réduits à `used` (null : vides, premier passage). */
const pruning = (used) => ({
  name: 'demo',
  setup(b) {
    b.onLoad({ filter: /\.ts$/ }, (args) => {
      const text = readFileSync(args.path, 'utf8');
      if (LANG_FILES.includes(rel(args.path))) {
        if (!used) return { contents: 'export default {};', loader: 'ts' };
        return { contents: pruneTexts(args.path, text, used, manifest), loader: 'ts' };
      }
      const out = pruneSource(args.path, text, manifest);
      return out === null ? undefined : { contents: out, loader: 'ts' };
    });
  },
});
const swap = {
  name: 'profil',
  setup(b) {
    b.onResolve({ filter: /\.js$/ }, (args) => {
      if (!args.importer) return;
      const ts = resolve(dirname(args.importer), args.path).replace(/\.js$/, '.ts');
      const rel = ts.slice(ROOT.length + 1).replace(/\\/g, '/');
      if (SWAPS[rel]) return { path: join(ROOT, SWAPS[rel]) };
      if (existsSync(ts)) return { path: ts };
    });
  },
};

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'js'), { recursive: true });
const options = {
  entryPoints: [join(ROOT, 'src/main.ts')],
  bundle: true,
  format: 'esm',
  target: 'es2020',
  minify: profile !== 'demo-test', // la démo de vérification reste lisible (traces d'erreur)
  legalComments: 'none',
  charset: 'utf8', // les textes restent lisibles (et cherchables) dans le fichier produit
  sourcemap: false,
  outfile: join(out, 'js/main.js'),
  plugins: [swap],
  metafile: true,
  logLevel: 'warning',
};
let used = null;
if (manifest) {
  // premier passage, textes vides : quels noms le code de la démo utilise-t-il ?
  const first = await build({ ...options, write: false, plugins: [swap, pruning(null)] });
  const code = first.outputFiles.map((f) => f.text).join('\n');
  used = new Set([...code.matchAll(/\.([A-Za-z_$][\w$]*)/g), ...code.matchAll(/["'`]([A-Za-z_$][\w$]*)["'`]/g)].map((x) => x[1]));
}
const result = await build(manifest ? { ...options, plugins: [swap, pruning(used)] } : options);
if (manifest) {
  console.log(`démo : ${manifest.maps.length} cartes, ${manifest.scripts.size} scripts, ${manifest.clues.size} indices, ${manifest.items.size} objets, ${manifest.memoCount} souvenirs`);
}

// les fichiers statiques
for (const f of ['index.html', 'privacy.html', 'style.css', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png']) copyFileSync(join(ROOT, f), join(out, f));
if (existsSync(join(ROOT, 'fonts/VT323-Regular.ttf'))) {
  mkdirSync(join(out, 'fonts'), { recursive: true });
  copyFileSync(join(ROOT, 'fonts/VT323-Regular.ttf'), join(out, 'fonts/VT323-Regular.ttf'));
}
writeFileSync(join(out, '.nojekyll'), '');
// le style du mode dev et du mode capture (entre /* @dev */ et /* @end-dev */) n'a rien à faire ici
const css = readFileSync(join(out, 'style.css'), 'utf8');
const stripped = css.replace(/\/\* @dev\b[^*]*\*\/[\s\S]*?\/\* @end-dev \*\/\n?/g, '');
if (/@dev|@end-dev/.test(stripped)) throw new Error('style.css : un bloc /* @dev */ sans /* @end-dev */');
// les commentaires du style non plus (ils parlent de la suite de l'histoire)
writeFileSync(join(out, 'style.css'), stripped.replace(/\/\*[\s\S]*?\*\/\n?/g, ''));
if (manifest) {
  // l'écran de chargement d'Azura (index.html) : ses phrases n'ont rien à faire dans la démo
  const page = readFileSync(join(out, 'index.html'), 'utf8');
  const noAz = page.replace(/^\s*az: \[.*\],\n/gm, '');
  if (noAz === page) throw new Error('index.html : phrases de chargement d’Azura introuvables');
  writeFileSync(join(out, 'index.html'), noAz);
}

// contre le cache des navigateurs : l'adresse du script et du style change avec leur contenu
const hash = (f) => createHash('sha256').update(readFileSync(join(out, f))).digest('hex').slice(0, 10);
const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
const label = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(' ', ' · ');
const html = readFileSync(join(out, 'index.html'), 'utf8')
  .replace('src="js/main.js"', `src="js/main.js?v=${hash('js/main.js')}"`)
  .replace('href="style.css"', `href="style.css?v=${hash('style.css')}"`)
  .replace('</body>', `<!-- ${profile} ${stamp} -->\n</body>`)
  .replace('__VERSION__', label);
writeFileSync(join(out, 'index.html'), html);

const inputs = Object.keys(result.metafile.inputs);
const size = (readFileSync(join(out, 'js/main.js')).length / 1024).toFixed(0);
console.log(`build:${profile} → ${out} (${inputs.length} modules, main.js ${size} Ko)`);
