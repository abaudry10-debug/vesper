#!/usr/bin/env node
// Construit une ancienne version du jeu, à partir d'un commit, pour des clips « avant / après ».
//
//   node tools/clips/build-version.mjs dbe4a74
//
// Le commit est extrait à part (git worktree, dans tools/clips/old/<commit>), sans toucher à
// votre dossier de travail, puis construit (npm run build). Résultat : tools/clips/old/<commit>/dist.
// Une scène qui contient "version": "dbe4a74" est filmée sur cette version (run-scene.mjs
// appelle ce script tout seul). Les vieilles versions n'ont pas le mode capture : la scène se
// joue alors aux touches seulement (pas de warp, de drapeaux…).
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, symlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');

function sh(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} :\n${r.stdout}${r.stderr}`);
  return r.stdout.trim();
}

/** Construit (si besoin) la version `rev` et renvoie le dossier dist/ à servir. */
export function ensureVersion(rev) {
  const sha = sh('git', ['rev-parse', '--short', `${rev}^{commit}`], ROOT);
  const dir = join(HERE, 'old', sha);
  const dist = join(dir, 'dist');
  if (existsSync(join(dist, 'index.html'))) return dist;
  if (!existsSync(dir)) {
    console.log(`Version ${sha} : extraction (git worktree)…`);
    sh('git', ['worktree', 'add', '--detach', dir, sha], ROOT);
  }
  // la police n'est pas dans git : on reprend celle du dossier de travail
  if (existsSync(join(ROOT, 'fonts')) && !existsSync(join(dir, 'fonts'))) cpSync(join(ROOT, 'fonts'), join(dir, 'fonts'), { recursive: true });
  // les dépendances (TypeScript) : celles du projet si elles existent, sinon npm install
  if (!existsSync(join(dir, 'node_modules'))) {
    if (existsSync(join(ROOT, 'node_modules', 'typescript'))) symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'), 'dir');
    else sh('npm', ['install', '--no-audit', '--no-fund'], dir);
  }
  console.log(`Version ${sha} : construction…`);
  sh('npm', ['run', 'build'], dir);
  return dist;
}

/** Retire les versions extraites (git worktree remove). */
export function cleanVersions() {
  const list = sh('git', ['worktree', 'list', '--porcelain'], ROOT)
    .split('\n')
    .filter((l) => l.startsWith('worktree ') && l.includes(join('tools', 'clips', 'old')))
    .map((l) => l.slice('worktree '.length));
  for (const d of list) sh('git', ['worktree', 'remove', '--force', d], ROOT);
  return list.length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rev = process.argv[2];
  if (!rev) {
    console.error('usage : node tools/clips/build-version.mjs <commit> | --clean');
    process.exit(1);
  }
  if (rev === '--clean') console.log(`${cleanVersions()} version(s) retirée(s).`);
  else console.log(`→ ${ensureVersion(rev)}`);
}
