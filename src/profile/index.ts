// Le profil de build : ce que CETTE version du jeu ajoute au moteur.
//
// Ce fichier-ci est celui de build:dev (la compilation tsc habituelle) : mode développeur (?dev,
// cinq touchers sur le titre), mode capture des outils de clips (?capture), hook de test window.__game.
// build:demo et build:app (scripts/build.mjs) le remplacent à la compilation par demo.ts ou app.ts :
// ces outils n'y sont donc pas cachés, ils n'existent pas dans le JavaScript produit.
import type { Chapter } from '../engine/chapter.js';
import type { Game } from '../engine/game.js';
import { setupDev } from '../engine/dev.js';
import * as ui from '../engine/ui.js';
import { captureZoom as zoom, setupCapture } from '../engine/capture.js';
import { vesper } from '../chapters/vesper/index.js';
import { VESPER_DEV } from '../chapters/vesper/devtools.js';
import { azura } from '../chapters/azura/index.js';
import { JOURNEY_AZ } from '../chapters/azura/parcours.js';
import type { Purchases } from '../engine/purchases.js';
import { fakePurchases } from '../purchases/fake.js';

// les raccourcis du menu dev, branchés sur les chapitres
vesper.dev = VESPER_DEV;
azura.dev = { presets: [], journey: JOURNEY_AZ, actions: [] };

export const BUILD: 'dev' | 'demo' | 'app' = 'dev';

/** Les chapitres de ce build, le chapitre 1 en premier ; Azura, ou null s'il n'y est pas. */
export const CHAPTERS: Chapter[] = [vesper, azura];
export const AZURA: Chapter | null = azura;

/** Les achats intégrés : ici le faux magasin (voir src/engine/purchases.ts) ; null s'il n'y a rien à vendre. */
export const PURCHASES: Purchases | null = fakePurchases;

/** Ce que main.ts confie aux outils. */
export interface ToolsHost {
  game: () => Game;
  inGame: () => boolean;
  chapters: Chapter[];
  /** Nouvelle partie / reprise du chapitre donné. */
  start: (c: Chapter) => void;
  resume: (c: Chapter) => void;
  /** Recommencer un chapitre (sa sauvegarde est effacée). */
  restart: (c: Chapter) => void;
  /** Le passage du chapitre 1 au 2. */
  bridge?: () => void;
  resize: () => void;
}

/** La taille d'un pixel imposée par la capture (0 : calcul habituel). */
export const captureZoom = zoom;

export function installTools(h: ToolsHost) {
  // Hook de test : permet aux captures automatiques de piloter le jeu.
  (window as unknown as { __game: () => Game }).__game = h.game;
  const byId = (id: string) => h.chapters.find((c) => c.id === id) ?? h.chapters[0];
  // Mode capture (?capture) : l'API des outils de clips (tools/clips).
  setupCapture({ game: h.game, start: (id) => h.start(byId(id)), resume: (id) => h.resume(byId(id)), resize: h.resize });
  // recommencer un chapitre depuis zéro (sa sauvegarde est effacée, l'autre est gardée)
  const restart = (c: Chapter) => ui.confirm(`Recommencer « ${c.title} » depuis le début ? Sa sauvegarde sera effacée.`, () => h.restart(c));
  setupDev(h.game, h.inGame, [
    ...h.chapters.map((c, i) => ({ label: `Chapitre ${i + 1} · ${c.id === 'vesper' ? 'Vesper' : 'Azura'}`, run: () => restart(c) })),
    ...(h.bridge ? [{ label: 'Passage du chapitre 1 au 2', run: h.bridge }] : []),
  ]);
}
