// Langues du jeu (français, anglais). Tout le texte affiché passe par ici.
//
// Chaque partie du jeu range ses textes dans un dossier `lang/` : `fr.ts` (la référence) et `en.ts`,
// qui doit avoir exactement la même forme (TypeScript le vérifie, et tests/i18n.test.ts aussi).
// Le code lit le texte de la langue courante avec `texts({ fr, en })()`.
//
// La langue : `?lang=en` dans l'adresse (captures), sinon le choix mémorisé du joueur,
// sinon celle de l'appareil (français si elle commence par « fr », anglais sinon).
// Les sauvegardes ne contiennent aucun texte : on peut changer de langue en cours de partie.

export type Lang = 'fr' | 'en';
export const LANGS: Lang[] = ['fr', 'en'];
/** Le nom de chaque langue, écrit dans cette langue (pour le menu). */
export const LANG_NAMES: Record<Lang, string> = { fr: 'Français', en: 'English' };

const KEY = 'vesper.lang';
const isLang = (v: unknown): v is Lang => v === 'fr' || v === 'en';

/** La langue de l'appareil : français si elle commence par « fr », anglais sinon. */
export function deviceLang(langs: readonly string[] = typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language]): Lang {
  return (langs[0] ?? '').toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

function detect(): Lang {
  if (typeof window === 'undefined') return 'fr';
  const q = new URLSearchParams(window.location.search).get('lang');
  if (isLang(q)) return q;
  try {
    const saved = localStorage.getItem(KEY);
    if (isLang(saved)) return saved;
  } catch {
    /* stockage indisponible */
  }
  return deviceLang();
}

let current: Lang = detect();
const listeners: (() => void)[] = [];
if (typeof document !== 'undefined') document.documentElement.lang = current;

export const lang = (): Lang => current;

/** Change la langue (et la mémorise) ; les écrans ouverts se mettent à jour par onLang. */
export function setLang(l: Lang, remember = true) {
  current = l;
  if (remember) {
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* rien */
    }
  }
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  for (const fn of listeners) fn();
}

/** Appelé à chaque changement de langue. */
export function onLang(fn: () => void) {
  listeners.push(fn);
}

/** Les dictionnaires d'une partie du jeu, dans toutes les langues : renvoie celui de la langue courante. */
export function texts<T>(dicts: Record<Lang, T>): () => T {
  return () => dicts[current];
}

/**
 * Un objet de données (indice, objet du sac, lieu…) dont certains champs texte suivent la langue :
 * chaque champ de `text()` devient un accesseur, lu au moment de l'affichage.
 */
export function localized<T extends object, X extends object>(base: T, text: () => X): T & X {
  for (const k of Object.keys(text())) {
    Object.defineProperty(base, k, { get: () => (text() as Record<string, unknown>)[k], enumerable: true, configurable: true });
  }
  return base as T & X;
}

/**
 * Un nombre au format de la langue : 4 211 et 47,2 en français, 4,211 et 47.2 en anglais.
 * `decimals` : nombre de chiffres après la virgule (aucun par défaut).
 */
export function num(n: number, decimals = 0, l: Lang = current): string {
  const [int, dec] = Math.abs(n).toFixed(decimals).split('.');
  const group = l === 'fr' ? ' ' : ',';
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  return (n < 0 ? '–' : '') + grouped + (dec ? (l === 'fr' ? ',' : '.') + dec : '');
}
