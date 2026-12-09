// Le profil de build:demo : aucun outil de développement ni de capture (voir index.ts).
// scripts/build.mjs met ce fichier à la place de profile/index.ts : dev.ts et capture.ts ne sont pas compilés.
import type { ToolsHost } from './index.js';

export type { ToolsHost };
export const BUILD: 'dev' | 'demo' | 'app' = 'demo';
export const captureZoom = () => 0;
export function installTools(_h: ToolsHost) {}
