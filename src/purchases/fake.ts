// Le faux magasin de build:dev : l'achat est une case dans localStorage (vesper.owned.azura).
// Il imite la boutique : une confirmation avec le prix, puis l'achat. Le menu dev bascule l'état
// (setFakeOwned) pour voir le jeu comme quelqu'un qui n'a pas encore acheté le chapitre 2.
// Jamais dans build:demo ni build:app : seul profile/index.ts l'importe.
import { AZURA_PRODUCT, listeners, type ProductId, type Purchases } from '../engine/purchases.js';
import { lang } from '../engine/i18n.js';
import { UI } from '../engine/lang/index.js';
import * as ui from '../engine/ui.js';

const KEY = 'vesper.owned.azura';
/** Le prix du faux magasin. Sur l'App Store, c'est la grille de prix d'Apple qui décide. */
const FAKE_PRICE = { amount: 0.99, currency: 'EUR' };
const changed = listeners();

const owned = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

export function setFakeOwned(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    /* rien */
  }
  changed.emit();
}
export const fakeOwned = owned;

const price = () => new Intl.NumberFormat(lang() === 'fr' ? 'fr-FR' : 'en-IE', { style: 'currency', currency: FAKE_PRICE.currency }).format(FAKE_PRICE.amount);

export const fakePurchases: Purchases = {
  state: (id: ProductId) => (id === AZURA_PRODUCT && owned() ? 'purchased' : 'purchasable'),
  price: () => price(),
  buy: (id) =>
    new Promise((done) => {
      if (id !== AZURA_PRODUCT) return done(false);
      ui.confirm(
        UI().chapters.buy(price()),
        () => (setFakeOwned(true), done(true)),
        () => done(false),
        UI().chapters.buyChoices(price()),
      );
    }),
  restore: async () => (owned() ? 1 : 0),
  onChange: changed.add,
};
