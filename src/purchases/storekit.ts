// L'emplacement de StoreKit pour build:app (Capacitor). PAS ENCORE ACTIVÉ : tant que rien n'est branché ici,
// le chapitre 2 est « unavailable » (bouton « Bientôt » sur l'accueil) et rien n'est vendu.
//
// Pour l'activer :
// 1. Créer le produit dans App Store Connect : achat intégré « non consommable », identifiant AZURA_PRODUCT
//    (src/engine/purchases.ts), prix choisi dans la grille d'Apple.
// 2. Ajouter un plugin Capacitor d'achats intégrés (npm install … puis npx cap sync ios) et activer la
//    capacité « In-App Purchase » dans Xcode / le profil.
// 3. Remplir les quatre fonctions ci-dessous avec ce plugin :
//      - au démarrage : charger le produit (son prix localisé) et les achats déjà faits → state(), price() ;
//      - buy() : lancer l'achat, attendre la transaction, la terminer (finish) ; « pending » pendant ce temps ;
//      - restore() : restaurer les transactions (bouton « Restaurer les achats », exigé par Apple) ;
//      - écouter les transactions qui arrivent hors de l'appli (accord parental, autre appareil) → changed.emit().
// 4. Tester dans le bac à sable d'Apple (TestFlight).
// L'état peut être gardé en cache (localStorage) pour jouer hors ligne, mais StoreKit fait foi.
import { listeners, type Purchases } from '../engine/purchases.js';

const changed = listeners();

export const storekitPurchases: Purchases = {
  state: () => 'unavailable',
  price: () => null,
  buy: async () => false,
  restore: async () => 0,
  onChange: changed.add,
};
