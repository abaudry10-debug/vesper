import { texts } from '../../../engine/i18n.js';
import en from './en.js';
import fr from './fr.js';

/** Les textes du chapitre 2, dans la langue courante. */
export const A = texts({ fr, en });
/** Les répliques des scripts. */
export const S = () => A().s;
