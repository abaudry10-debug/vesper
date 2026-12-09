#!/usr/bin/env node
// npm run publish:demo [dossier]
//
// Construit la démo (build:demo) et prépare le dépôt PUBLIC vesper-app, qui ne contient que ça : le jeu
// complet et ses sources restent dans ce dépôt-ci (qui peut devenir privé). Par défaut le dossier est
// ../vesper-app (à côté de celui-ci). Le script ne pousse rien : il affiche les commandes à lancer.
//
// Le dossier est entièrement remplacé, sauf .git/ (l'historique du dépôt public) et CNAME (un nom de domaine
// éventuel). Il refuse un dossier qui n'est ni vide, ni un dépôt vesper-app déjà préparé par ce script.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = resolve(process.argv[2] ?? join(ROOT, '..', 'vesper-app'));
const MARK = '<!-- vesper-app : préparé par npm run publish:demo -->';
const KEEP = new Set(['.git', 'CNAME']);

const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

// 1. la démo, et ses tests (rien du mode dev, rien d'après la coupure)
run(process.execPath, [join(ROOT, 'scripts/build.mjs'), 'demo']);
run(process.execPath, ['--import', './tests/register.mjs', '--test', 'tests/builds.test.ts'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });

// 2. le dossier du dépôt public
if (existsSync(target)) {
  const files = readdirSync(target).filter((f) => !KEEP.has(f));
  const readme = join(target, 'README.md');
  const ours = existsSync(readme) && readFileSync(readme, 'utf8').includes(MARK);
  if (files.length && !ours) {
    console.error(`${target} n'est pas vide et n'a pas été préparé par ce script : je n'y touche pas.`);
    process.exit(1);
  }
  for (const f of files) rmSync(join(target, f), { recursive: true, force: true });
} else mkdirSync(target, { recursive: true });

cpSync(join(ROOT, 'dist-demo'), target, { recursive: true });
// le compte GitHub : celui de ce dépôt-ci (origin), sinon à remplacer à la main
const origin = spawnSync('git', ['remote', 'get-url', 'origin'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
const owner = /github\.com[/:]([^/]+)\//.exec(origin)?.[1] ?? '<compte>';
const url = `https://${owner.toLowerCase()}.github.io/vesper-app/`;
writeFileSync(
  join(target, 'README.md'),
  `${MARK}
# Vesper — démo web

Le début de **Vesper**, un jeu d'exploration en pixel art d'Afterglow Studio : tu te réveilles seul dans une
ville morte, avec Pixel.

**Jouer : ${url}**

La suite de l'histoire arrive sur l'App Store. Suivre le développement : @afterglowstudiodev
(TikTok, YouTube, Instagram).

Ce dépôt ne contient que la version web compilée de la démo ; il est publié tel quel par GitHub Pages.
`,
);
// pas de Jekyll : les fichiers sont servis tels quels
writeFileSync(join(target, '.nojekyll'), '');

// 3. un dépôt git, et les commandes pour publier
const fresh = !existsSync(join(target, '.git'));
if (fresh) run('git', ['init', '-q', '-b', 'main'], { cwd: target });
const version = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
const rel = relative(process.cwd(), target) || '.';
console.log(`
Démo prête dans ${target} (build de ${version}).
Pour la publier :

  cd ${rel}${fresh ? '\n  git remote add origin https://github.com/${owner}/vesper-app.git' : ''}
  git add -A
  git commit -m "Démo ${version}"
  git push${fresh ? ' -u origin main' : ''}
${fresh ? `
La première fois : sur GitHub, créer le dépôt PUBLIC vesper-app (vide), puis Settings → Pages →
Source « Deploy from a branch », branche main, dossier / (root).
` : ''}
Adresse de la démo : ${url}
`);
