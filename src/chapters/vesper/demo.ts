// La démo web (build:demo) : le début du chapitre 1, jusqu'à la première vague de chaleur vécue avec Pixel.
//
// Quand cette vague passe (le lac toxique s'évapore), la démo s'arrête sur l'écran « À suivre… ».
// Ce qui vient après n'est pas dans les fichiers de la démo : scripts/build.mjs ne garde que les cartes
// de DEMO_MAPS (et les scripts, indices et objets qu'on y trouve), remplace ending.ts par ending.demo.ts,
// et ne garde des textes que ceux qu'utilise la démo.
//
// La démo a sa propre sauvegarde : elle ne touche jamais celle du jeu complet.
import type { Chapter, ChapterHooks } from '../../engine/chapter.js';
import type { Game } from '../../engine/game.js';
import { playTheme, sfx } from '../../engine/audio.js';
import { releaseAll } from '../../engine/input.js';
import * as ui from '../../engine/ui.js';
import { vesper } from './index.js';
import { D, S } from './lang/index.js';

/** Les cartes de la démo (scripts/build.mjs lit cette liste : une chaîne par carte, sur une ligne). */
export const DEMO_MAPS = ['lab', 'vesper', 'quartier', 'research', 'centrale'];

/**
 * Ce qui n'arrive qu'après la coupure : dans la démo, « a-t-on ce drapeau, cet objet ? » vaut toujours non
 * (scripts/build.mjs le remplace par false), et les branches qui en dépendent disparaissent avec leurs textes.
 */
export const DEMO_LATE_FLAGS = ['pondDry', 'pondSeen', 'wave3Done', 'suitTaken', 'leaOpen', 'readLeaDiary', 'hasLamp', 'lampBoxEmpty', 'memoHint', 'knowsCabin', 'noyauFound', 'signalFound', 'heliosOn', 'heatForecast', 'plansRead', 'podAssembled', 'podTuned', 'podKeyed', 'podNeedsPrime', 'primeHint', 'sealedOpen', 'antennaTaken', 'obsOpen', 'codebookRead', 'archLogin', 'archAzura', 'turbinesOpen'];
export const DEMO_LATE_ITEMS = ['combinaison', 'lampe', 'noyau', 'capteur', 'antenne', 'matrice'];

/** Où mènent les boutons de l'écran de fin. Le lien App Store : à remplir le jour de la sortie. */
export const LINKS = {
  appStore: '',
  social: [
    { name: 'TikTok', url: 'https://www.tiktok.com/@afterglowstudiodev' },
    { name: 'YouTube', url: 'https://www.youtube.com/@afterglowstudiodev' },
    { name: 'Instagram', url: 'https://www.instagram.com/afterglowstudiodev' },
  ],
  handle: '@afterglowstudiodev',
};

/** La démo est finie : la vague qui suit le réveil de Pixel est passée, plus rien n'est en cours. */
const finished = (g: Game) => g.flags.has('wave2Done') && !g.rescue && !g.wake && !ui.dialogOpen() && !g.cut;

let shown = false;
function showEnd(g: Game) {
  if (shown) return;
  shown = true;
  g.locked = true;
  releaseAll();
  g.flags.add('demoEnd');
  g.save();
  ui.fade(() => {
    playTheme('title');
    sfx.success();
    const T = D();
    const el = document.createElement('div');
    el.className = 'demo-end';
    const h = document.createElement('h2');
    h.textContent = T.endTitle;
    const p = document.createElement('p');
    p.textContent = T.endText;
    const store = document.createElement(LINKS.appStore ? 'a' : 'button') as HTMLAnchorElement & HTMLButtonElement;
    store.className = 'menu primary';
    if (LINKS.appStore) {
      store.href = LINKS.appStore;
      store.target = '_blank';
      store.rel = 'noopener';
      store.textContent = T.endStore;
    } else {
      store.disabled = true;
      store.textContent = T.endSoon;
    }
    const follow = document.createElement('p');
    follow.className = 'demo-follow';
    follow.textContent = `${T.follow} · ${LINKS.handle}`;
    const links = document.createElement('div');
    links.className = 'demo-links';
    for (const s of LINKS.social) {
      const a = document.createElement('a');
      a.href = s.url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = s.name;
      links.appendChild(a);
    }
    const back = document.createElement('button');
    back.className = 'menu';
    back.textContent = T.back;
    back.addEventListener('click', () => location.reload());
    el.append(h, p, store, follow, links, back);
    document.body.appendChild(el);
  });
}

const base = vesper.hooks;
const hooks: ChapterHooks = {
  ...base,
  update(g, dt) {
    base.update?.(g, dt);
    if (finished(g)) showEnd(g);
  },
};

// Pendant la vague, un joueur rapide pourrait atteindre la maison de Betti ou la porte de la centrale,
// que Pixel sait ouvrir : elles restent fermées (ce qu'il y a derrière n'est pas dans la démo).
type Api = Parameters<NonNullable<(typeof vesper.scripts)[string]>>[0];
const scripts = {
  ...vesper.scripts,
  leaHouse: (api: Api) => (api.has('pixelOn') ? api.say(D().notNow) : api.say(S().leaHouse_2)),
  heliosDoor: (api: Api) => (api.has('pixelOn') ? api.say(D().notNow) : vesper.scripts.heliosDoor?.(api)),
};

/** Le chapitre 1 de la démo : le même, avec sa sauvegarde, sa fin et rien d'autre. */
export const vesperDemo: Chapter = Object.defineProperties({} as Chapter, {
  ...Object.getOwnPropertyDescriptors(vesper),
  saveKey: { value: 'vesper-demo-save-v1', enumerable: true },
  hooks: { value: hooks, enumerable: true },
  scripts: { value: scripts, enumerable: true },
  legacy: { value: undefined, enumerable: true },
});
