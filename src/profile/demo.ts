// Le profil de build:demo : aucun outil de développement ni de capture (voir index.ts).
// scripts/build.mjs met ce fichier à la place de profile/index.ts : dev.ts et capture.ts ne sont pas compilés.
import type { Chapter } from '../engine/chapter.js';
import type { Purchases } from '../engine/purchases.js';
import type { ToolsHost } from './index.js';
import { vesperDemo } from '../chapters/vesper/demo.js';

export type { ToolsHost };
export const BUILD: 'dev' | 'demo' | 'app' = 'demo';
// la démo : le début du chapitre 1 seulement (src/chapters/vesper/demo.ts), pas d'Azura
export const CHAPTERS: Chapter[] = [vesperDemo];
export const AZURA: Chapter | null = null;
// la démo ne vend rien
export const PURCHASES: Purchases | null = null;
export const captureZoom = () => 0;
export function installTools(_h: ToolsHost) {}
