// Mode capture (?capture) : pour filmer des clips (tools/clips). Rien ne change pour le joueur :
// sans ?capture dans l'adresse, ce fichier n'expose rien.
//
// Options dans l'adresse :
//   ?capture            le mode, et l'API window.__capture
//   &pad=0              cache la manette (sa place reste vide : le cadrage ne bouge pas)
//   &zoom=4             taille d'un pixel du jeu, en pixels CSS (sinon : le calcul habituel)
//   &lang=en            la langue (comme d'habitude)
// Le bouton DEV est toujours caché en mode capture.
import type { Dir } from './sprites.js';
import type { Game } from './game.js';
import { ch } from './chapter.js';
import { setLang, type Lang } from './i18n.js';
import * as ui from './ui.js';

const params = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);

/** Le mode capture est-il actif ? */
export const captureEnabled = () => params.has('capture');

let zoom = Number(params.get('zoom')) || 0;
/** La taille d'un pixel du jeu imposée par la capture (0 : calcul habituel). */
export const captureZoom = () => (captureEnabled() ? zoom : 0);

/** Ce que main.ts confie à la capture. */
export interface CaptureHost {
  game: () => Game;
  /** Nouvelle partie du chapitre donné ('vesper' ou 'azura'). */
  start: (chapterId: string) => void;
  /** Reprend la sauvegarde du chapitre donné. */
  resume: (chapterId: string) => void;
  resize: () => void;
}

function setPad(on: boolean) {
  document.body.classList.toggle('capture-nopad', !on);
}

/** Installe l'API window.__capture (seulement avec ?capture). */
export function setupCapture(host: CaptureHost) {
  if (!captureEnabled()) return;
  document.body.classList.add('capture');
  setPad(params.get('pad') !== '0');
  const g = host.game;
  const api = {
    /** Nouvelle partie (intro comprise) d'un chapitre. */
    start: (chapterId = 'vesper') => host.start(chapterId),
    resume: (chapterId = 'vesper') => host.resume(chapterId),
    /** L'état utile pour piloter une scène. */
    state: () => {
      const x = g();
      return {
        chapter: ch().id,
        map: x.map.id,
        x: x.x,
        y: x.y,
        dir: x.dir,
        moving: !!x.moving,
        locked: x.locked,
        dialog: ui.dialogOpen(),
        heat: x.heatPhase,
        flags: [...x.flags],
        items: [...x.items],
      };
    },
    /** Saute l'intro (ou tout dialogue en cours) : l'écran s'allume, la musique démarre. */
    skipIntro: () => {
      ui.closeDialog();
      const game = g();
      game.blackout = false;
      game.startMusic();
    },
    /** La ligne de dialogue en cours s'écrit-elle encore ? */
    dialogTyping: () => ui.dialogTyping(),
    hero: () => ({ x: g().x, y: g().y, dir: g().dir, moving: !!g().moving }),
    dialogOpen: () => ui.dialogOpen(),
    /** Téléporte le héros ; `fade` : avec le fondu habituel (sinon, instantané). */
    warp: (map: string, x: number, y: number, dir: Dir = 'down', fade = false) => {
      const game = g();
      if (fade) return game.warp(map, x, y, dir);
      game.map = ch().maps[map];
      game.x = x;
      game.y = y;
      game.dir = dir;
      game.moving = null;
      game.locked = false;
      game.pixelMode = 'follow';
      if (game.flags.has('pixelOn')) game.placePixelBehind();
      game.startMusic();
    },
    flags: (add: string[] = [], remove: string[] = []) => {
      const game = g();
      for (const f of add) game.flags.add(f);
      for (const f of remove) game.flags.delete(f);
      if (add.includes('pixelOn')) game.placePixelBehind();
    },
    items: (add: string[] = [], remove: string[] = []) => {
      const game = g();
      for (const i of add) game.items.add(i);
      for (const i of remove) game.items.delete(i);
    },
    clues: (add: string[] = []) => {
      for (const c of add) g().clues.add(c);
    },
    useItem: (id: string) => g().useItem(id),
    /** Une vague de chaleur, tout de suite (en extérieur). */
    startHeat: (kind = 'cycle', strength = 1) => g().startHeat(kind, strength),
    replayMemory: (n: number) => g().replayMemory(n),
    save: () => g().save(),
    zoom: (z: number) => {
      zoom = z;
      host.resize();
    },
    pad: (on: boolean) => setPad(on),
    lang: (l: Lang) => setLang(l, false),
    /** Le rectangle de l'écran de jeu (sans la manette), en pixels CSS. */
    screenRect: () => {
      const r = document.getElementById('screen')!.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    },
    /** Le héros à l'écran, en pixels CSS (pour un recadrage serré). */
    heroRect: () => {
      const game = g();
      const cv = document.getElementById('game') as HTMLCanvasElement;
      const r = cv.getBoundingClientRect();
      const k = r.width / cv.width;
      const [hx, hy] = game.heroPixel();
      const view = { w: cv.width, h: cv.height };
      const camX = Math.round(hx + 8 - view.w / 2);
      const camY = Math.round(hy + 8 - view.h / 2);
      return { x: r.left + (hx - camX) * k, y: r.top + (hy - camY) * k, w: 16 * k, h: 16 * k };
    },
    game: () => g(),
  };
  (window as unknown as { __capture: typeof api }).__capture = api;
}
