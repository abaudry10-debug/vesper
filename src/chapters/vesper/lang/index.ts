import { texts } from '../../../engine/i18n.js';
import en from './en.js';
import fr from './fr.js';

/** Les textes du chapitre 1, dans la langue courante. */
export const V = texts({ fr, en });
/** Les répliques des scripts. */
export const S = () => V().s;
/** Les répliques de la logique du chapitre (capsule 07, Sonde, pelle…). */
export const L = () => V().logic;
/** Les textes de la démo web (écran de fin…). */
export const D = () => V().demo;
