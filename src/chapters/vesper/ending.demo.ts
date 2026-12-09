// La démo (build:demo) : à la place de ending.ts, rien. La fin du chapitre 1 n'est pas dans ses fichiers.
// (La capsule 07 n'y réagit qu'en simple objet : la démo s'arrête bien avant.)
import type { Game } from '../../engine/game.js';

type Seq = { stage: 'unplug' | 'walk' | 'prime' | 'enter' | 'glow'; t: number; path: [number, number][] } | null;
export function podInteract(_g: Game) {}
export function askPrime(_g: Game) {}
export function finale(_g: Game) {}
export function updateEnding(_g: Game, _dt: number) {}
export const endSeq = (_g: Game): Seq => null;
export const podGlow = (_g: Game) => 0;
