// Les outils du mode développeur pour le chapitre 1 : raccourcis vers des moments de la partie.
// Seul le profil build:dev (src/profile/index.ts) importe ce fichier : il n'existe pas dans la démo ni dans l'appli.
import type { Chapter } from '../../engine/chapter.js';
import { finale } from './ending.js';

export const VESPER_DEV: NonNullable<Chapter['dev']> = {
  presets: [
    { label: 'Pixel réveillé', flags: ['firstOutside', 'wave1Done', 'sondeHint', 'knowsBattery', 'batteryFound', 'pixelOn'], items: ['sonde', 'pelle'] },
    {
      label: 'Lac asséché, chez Betti',
      flags: [...['firstOutside', 'wave1Done', 'sondeHint', 'knowsBattery', 'batteryFound', 'pixelOn'], 'wave2Done', 'pondDry', 'pondSeen', 'suitTaken', 'leaOpen', 'readLeaDiary', 'hasLamp'],
      items: ['sonde', 'pelle', 'combinaison', 'lampe', 'ecrou'],
    },
    {
      label: 'Hélios rallumé',
      flags: [...['firstOutside', 'wave1Done', 'sondeHint', 'knowsBattery', 'batteryFound', 'pixelOn'], 'wave2Done', 'pondDry', 'pondSeen', 'suitTaken', 'leaOpen', 'readLeaDiary', 'hasLamp', 'wave3Done', 'noyauFound', 'signalFound', 'badge', 'researchOpen', 'turbinesOpen', 'heliosOn', 'heatForecast'],
      items: ['sonde', 'pelle', 'combinaison', 'lampe', 'ecrou', 'noyau', 'capteur', 'badge'],
    },
    {
      label: 'Capsule prête (amorce)',
      flags: [...['firstOutside', 'wave1Done', 'sondeHint', 'knowsBattery', 'batteryFound', 'pixelOn'], 'wave2Done', 'pondDry', 'pondSeen', 'wave3Done', 'heliosOn', 'plansRead', 'podAssembled', 'podTuned', 'podKeyed', 'podNeedsPrime', 'primeHint'],
      items: ['sonde', 'pelle'],
      at: { map: 'lab', x: 2, y: 3, dir: 'up' },
    },
  ],
  actions: [
    {
      label: 'Lancer la fin',
      run: (g) => {
        for (const f of ['pixelOn', 'heliosOn', 'plansRead', 'podAssembled', 'podTuned', 'podKeyed', 'podNeedsPrime']) g.flags.add(f);
        g.warp('lab', 2, 3, 'up');
        window.setTimeout(() => finale(g), 900);
      },
    },
  ],
};
