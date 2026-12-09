import { onLang, texts } from '../i18n.js';
import en from './en.js';
import fr from './fr.js';

/** Les textes du moteur, dans la langue courante. */
export const UI = texts({ fr, en });

/** Le texte au bout d'un chemin « a.b.c » du dictionnaire du moteur (pour les attributs data-t). */
function at(path: string): string | undefined {
  let v: unknown = UI();
  for (const k of path.split('.')) v = (v as Record<string, unknown> | undefined)?.[k];
  return typeof v === 'string' ? v : undefined;
}

/** Remplit les textes fixes de la page : data-t (le texte), data-t-aria (l'étiquette d'accessibilité). */
export function applyStaticText(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-t]').forEach((el) => {
    const t = at(el.dataset.t!);
    if (t !== undefined) el.textContent = t;
  });
  root.querySelectorAll<HTMLElement>('[data-t-aria]').forEach((el) => {
    const t = at(el.dataset.tAria!);
    if (t !== undefined) el.setAttribute('aria-label', t);
  });
}

if (typeof document !== 'undefined') onLang(() => applyStaticText());
