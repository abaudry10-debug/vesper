// Les achats intégrés : une seule porte d'entrée pour tout le jeu.
//
// main.ts ne sait rien de la boutique : il demande l'état d'un produit, son prix, et lance un achat ou une
// restauration. Chaque build branche son implémentation (src/profile/) :
//   build:dev   src/purchases/fake.ts      un faux magasin (localStorage), et l'interrupteur du menu dev
//   build:app   src/purchases/storekit.ts  l'emplacement de StoreKit (Capacitor), pas encore activé
//   build:demo  aucun : la démo ne vend rien
//
// Le prix n'est écrit nulle part dans le jeu : c'est la boutique qui le donne, déjà dans la devise du joueur.

/** Le chapitre 2. Le même identifiant que le produit créé dans App Store Connect. */
export const AZURA_PRODUCT = 'vesper.chapter2.azura';
export type ProductId = typeof AZURA_PRODUCT;

/**
 * purchasable  on peut l'acheter (le prix est connu)
 * purchased    acheté (ou restauré)
 * pending      un achat est en cours (la fenêtre d'Apple est ouverte, ou un accord parental attendu)
 * unavailable  la boutique ne répond pas, ou les achats ne sont pas encore en place
 */
export type PurchaseState = 'purchasable' | 'purchased' | 'pending' | 'unavailable';

export interface Purchases {
  state(id: ProductId): PurchaseState;
  /** Le prix affichable, déjà mis en forme dans la devise du joueur, ou null tant que la boutique ne l'a pas donné. */
  price(id: ProductId): string | null;
  /** Lance l'achat ; true s'il est acquis. La boutique affiche elle-même sa confirmation. */
  buy(id: ProductId): Promise<boolean>;
  /** Restaurer les achats (obligatoire sur l'App Store) ; le nombre de produits retrouvés. */
  restore(): Promise<number>;
  /** Appelé à chaque changement d'état ou de prix. */
  onChange(fn: () => void): void;
}

/** Une petite base commune : la liste des abonnés. */
export function listeners() {
  const fns: (() => void)[] = [];
  return { add: (fn: () => void) => void fns.push(fn), emit: () => fns.forEach((fn) => fn()) };
}
