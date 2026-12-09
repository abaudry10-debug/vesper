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

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PROFILES = ['demo', 'app'];
const profile = process.argv[2];
if (!PROFILES.includes(profile)) {
  console.error(`usage : node scripts/build.mjs ${PROFILES.join('|')}`);
  process.exit(1);
}
const out = join(ROOT, `dist-${profile}`);

/** Les remplacements de modules du profil : « tel module » → « tel autre fichier ». */
const SWAPS = {
  'src/profile/index.ts': `src/profile/${profile}.ts`,
};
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
const result = await build({
  entryPoints: [join(ROOT, 'src/main.ts')],
  bundle: true,
  format: 'esm',
  target: 'es2020',
  minify: true,
  legalComments: 'none',
  charset: 'utf8', // les textes restent lisibles (et cherchables) dans le fichier produit
  sourcemap: false,
  outfile: join(out, 'js/main.js'),
  plugins: [swap],
  metafile: true,
  logLevel: 'warning',
});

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
writeFileSync(join(out, 'style.css'), stripped);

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
