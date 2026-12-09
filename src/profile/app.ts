// Le profil de build:app : aucun outil de développement ni de capture (voir index.ts).
// scripts/build.mjs met ce fichier à la place de profile/index.ts : dev.ts et capture.ts ne sont pas compilés.
import type { Chapter } from '../engine/chapter.js';
import type { ToolsHost } from './index.js';
import { vesper } from '../chapters/vesper/index.js';
import { azura } from '../chapters/azura/index.js';
import type { Purchases } from '../engine/purchases.js';
import { storekitPurchases } from '../purchases/storekit.js';

export type { ToolsHost };
export const BUILD: 'dev' | 'demo' | 'app' = 'app';
export const CHAPTERS: Chapter[] = [vesper, azura];
export const AZURA: Chapter | null = azura;
// StoreKit, pas encore activé (voir src/purchases/storekit.ts)
export const PURCHASES: Purchases | null = storekitPurchases;
export const captureZoom = () => 0;
export function installTools(_h: ToolsHost) {}
