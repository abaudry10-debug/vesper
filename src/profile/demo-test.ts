// Le profil de vérification de la démo (node scripts/build.mjs demo-test → dist-demo-test/, jamais publié) :
// le contenu exact de la démo, plus le mode capture pour que les tests puissent la piloter.
import type { Chapter } from '../engine/chapter.js';
import type { Purchases } from '../engine/purchases.js';
import type { Game } from '../engine/game.js';
import type { ToolsHost } from './index.js';
import { captureZoom as zoom, setupCapture } from '../engine/capture.js';
import { vesperDemo } from '../chapters/vesper/demo.js';
import * as ui from '../engine/ui.js';

export type { ToolsHost };
export const BUILD: 'dev' | 'demo' | 'app' = 'demo';
export const CHAPTERS: Chapter[] = [vesperDemo];
export const AZURA: Chapter | null = null;
// la démo ne vend rien
export const PURCHASES: Purchases | null = null;
export const captureZoom = zoom;
export function installTools(h: ToolsHost) {
  (window as unknown as { __game: () => Game; __ui: typeof ui }).__game = h.game;
  (window as unknown as { __ui: typeof ui }).__ui = ui;
  setupCapture({ game: h.game, start: () => h.start(vesperDemo), resume: () => h.resume(vesperDemo), resize: h.resize });
}
