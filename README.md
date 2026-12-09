# Vesper

Jeu d'exploration en pixel art, façon Pokémon à l'ancienne, dans un monde futuriste post-apocalyptique.
Tu te réveilles dans une capsule, sans mémoire, au milieu d'une ville morte.
Chaque indice trouvé remplit ton **journal**, jusqu'à comprendre ce qui s'est passé… et trouver une issue.

**Jouer :** https://abaudry10-debug.github.io/vesper/

Sur iPhone : ouvre le lien dans Safari, puis **Partager → Sur l'écran d'accueil** pour jouer en plein écran.

## Contenu actuel (étape 1)

- **Cinq lieux** : laboratoire Lazare, ruines de Vesper, quartier des Tilleuls, centre de recherche, centrale solaire Hélios.
- **Le code de mission** : croiser le journal d'une mère et la plaque des missions pour ouvrir le centre de recherche.
- **La Sonde Lumen** : une jauge et un bip guident vers une source d'énergie enfouie.
- **La pelle** : on ne trouve la batterie qu'en creusant au bon endroit, Sonde allumée.
- **Pixel**, le chien robot : réactivé avec la batterie, il suit le joueur et passe par les conduits.
- **Sac à dos illustré** et **journal à questions**, qui se résolvent au fil des découvertes.

## Étape 2

- **Chez Betti** : Pixel ouvre la maison par la chatière ; ses dessins et son journal mènent à sa cabane secrète.
- **La lampe torche**, cachée derrière la tôle bleue du château d'eau.
- **Le métro dans le noir** : un halo de lumière autour du héros, trois stations et un dépôt (noyau de transfert, récepteur radio).
- **La colline de l'observatoire** : relevé de l'orbite, journal de veille de la mission Aurore.
- **La tour radio** : une molette de fréquence pour capter un signal lointain et indéchiffrable.

## Étape 3 — la fin

- **La salle des turbines** : Pixel prête son énergie pour ouvrir la porte ; le tableau de dérivation se rallume dans l'ordre inverse de l'arrêt noté par le technicien.
- **L'observatoire** (déblayé à la pelle) : la carte animée des orbites, où l'étoile errante frôle l'orbite de Vesper.
- **Le spatioport** : tableau des missions (la planète Azura), plans du pod, journal du Dr Varn, grille de décodage du signal.
- **Le laboratoire de culture**, derrière le hangar : des cuves semblables aux capsules, et ce qu'on y préparait.
- **L'ordinateur des archives** (vert sur noir) : photos et rapports des missions ratées ; le dossier d'Azura reste confidentiel.
- **La navette écrasée** : l'antenne de transmission.
- **La capsule 07** : assemblage, réglage sur le signal, clé de synchronisation, puis l'amorce… et la scène finale.

Commandes : croix pour marcher, **A** pour examiner, **Sac** pour tes objets, **Journal** pour tes découvertes.
Au clavier : flèches ou ZQSD, Espace pour A, I pour le sac, J pour le journal, Échap pour le menu.

## Technique

TypeScript + Canvas 2D, **aucune dépendance** à l'exécution. Tout le pixel art est dessiné en code.

Le code est découpé en un **moteur** commun et des **chapitres** branchés dessus.

| Dossier / fichier | Rôle |
| --- | --- |
| `src/engine/` | Moteur commun : déplacements, Pixel, chaleur, rendu, dialogues, son, sauvegarde |
| `src/engine/chapter.ts` | Ce qu'un chapitre fournit au moteur : contenu, réglages (vagues de chaleur, musique, style de dialogue), crochets |
| `src/engine/legacy.ts` | L'héritage d'un chapitre terminé, transmis au suivant |
| `src/engine/dev.ts` | Mode développeur caché (`?dev`, ou 5 touchers sur le titre), seulement dans build:dev |
| `src/profile/` | Ce qui change d'un build à l'autre (dev, démo, appli) |
| `src/chapters/vesper/` | Chapitre 1 : cartes, histoire, souvenirs de Pixel, code propre (capsule 07, fin, Sonde) |
| `src/chapters/azura/` | Chapitre 2 (en cours) : tranche verticale, jouable en mode développeur depuis l'écran titre |
| `src/main.ts` | Écran titre et chargement du chapitre |
| `tests/` | Vérifie que chaque objet est accessible et chaque indice obtenable |

```bash
npm install     # installe TypeScript et esbuild (outils de compilation seulement)
npm test        # vérifie les cartes, l'histoire, les langues et les builds publics
npm run build   # = build:dev, compile dans dist/
npm run serve   # joue sur http://localhost:8080
```

### Trois builds, un seul code

| Commande | Dossier | Pour qui | Contient |
| --- | --- | --- | --- |
| `npm run build:dev` (= `npm run build`) | `dist/` | toi | Tout le jeu, mode développeur (`?dev`, 5 touchers sur le titre), mode capture (`?capture`, outils de clips), Azura jouable. Compilation tsc, comme avant. |
| `npm run build:demo` | `dist-demo/` | la démo web publique | Le début du chapitre 1, sans outils. `npm run publish:demo` la prépare pour `vesper-app`. |
| `npm run build:app` | `dist-app/` | l'appli App Store (Capacitor) | Le jeu complet, sans outils. |

`build:demo` et `build:app` passent par `scripts/build.mjs` (esbuild, un seul fichier JavaScript). Ce qui
diffère d'un build à l'autre vit dans `src/profile/` : `index.ts` (dev), `demo.ts`, `app.ts`. Le script met le
bon fichier à la place de `profile/index.ts` ; ce qu'un profil n'importe pas (`engine/dev.ts`, `engine/capture.ts`,
les raccourcis du menu dev dans `chapters/*/devtools.ts`…) n'est donc pas dans le fichier produit. Le style du
mode dev, dans `style.css`, est entre `/* @dev */` et `/* @end-dev */` et retiré aussi.
`tests/builds.test.ts` construit les deux builds publics et y cherche des morceaux du mode dev et du mode capture.

Chaque push sur `main` lance les tests, compile et publie sur GitHub Pages.

#### La démo web

Elle s'arrête après la première vague de chaleur avec Pixel (le lac s'évapore) : écran « À suivre… »,
bouton App Store (« Bientôt sur l'App Store » tant que le lien n'est pas rempli), comptes @afterglowstudiodev.
Le lien App Store et les réseaux : `LINKS` dans `src/chapters/vesper/demo.ts`. Le point de coupure aussi
(`DEMO_MAPS`, les drapeaux et objets d'après la coupure).

Le reste n'est pas verrouillé, il est **absent** du fichier produit : `scripts/demo-prune.mjs` réécrit les
sources à la compilation (seulement les cartes de la démo, les scripts, indices, objets et souvenirs qu'on y
trouve ; les tests de drapeaux d'après la coupure deviennent `false` et esbuild retire ces branches) et les
dictionnaires (seuls les textes que le code de la démo lit). La fin du chapitre 1 est remplacée par
`ending.demo.ts`. Rien d'Azura n'y entre. `tests/builds.test.ts` cherche dans le build tout le texte de la fin,
des dossiers, des souvenirs d'après la coupure, des lieux absents et du chapitre 2.

La démo a sa propre sauvegarde (`vesper-demo-save-v1`) : elle ne touche jamais celle du jeu complet.

Pour vérifier la démo dans un navigateur (chaque objet de chaque carte, dans plusieurs états de la partie,
en français et en anglais, puis la partie jusqu'à l'écran de fin) :

```
node scripts/build.mjs demo-test && node tools/demo-check.mjs
```

(`dist-demo-test/` est la démo plus le mode capture pour la piloter ; jamais publiée.)

### Publier la démo (dépôt public vesper-app)

La démo est publiée depuis un dépôt **public** à part, `vesper-app`, qui ne contient que le build de la démo.
Ce dépôt-ci (le jeu complet, Azura, les sources) peut alors devenir privé.

```
npm run publish:demo            # construit la démo, la vérifie, et remplit ../vesper-app
cd ../vesper-app && git add -A && git commit -m "Démo" && git push
```

La première fois : créer sur GitHub le dépôt public `vesper-app` (vide), lancer `npm run publish:demo`
(il prépare le dossier et affiche les commandes, `git remote add` compris), pousser, puis dans le dépôt
`vesper-app` : Settings → Pages → « Deploy from a branch », branche `main`, dossier `/ (root)`.
La démo est alors à l'adresse **https://abaudry10-debug.github.io/vesper-app/** (une à deux minutes après le push).

Le script ne remplace que le contenu de ce dossier (il garde `.git/` et un éventuel `CNAME`) et refuse un
dossier qui n'est pas le sien.

**L'adresse actuelle** (`https://abaudry10-debug.github.io/vesper/`) continue de marcher : chaque push sur
`main` y publie le build dev, comme avant. Pour basculer :
1. publier `vesper-app` et vérifier la démo à sa nouvelle adresse ;
2. mettre ce lien dans les bios ;
3. passer `vesper` en privé (Settings → General → Danger Zone → Change visibility). Avec un compte GitHub
   gratuit, Pages ne publie pas un dépôt privé : l'ancienne adresse s'arrête alors (avec GitHub Pro, elle
   reste). Pour tester le jeu complet ensuite : `npm run build && npm run serve`.

Les deux adresses sont sur le même domaine (`abaudry10-debug.github.io`), donc partagent le stockage du
navigateur : c'est pour ça que la démo a sa propre sauvegarde.

**Secrets.** Aucun dans le dépôt, son historique ou les builds (vérifié). `.gitignore` écarte les `.env`,
les clés et certificats Apple (`*.p12`, `*.p8`, `*.cer`, `*.mobileprovision`…), les keystores et les
dossiers natifs `ios/` et `android/`. Les clés de signature iOS iront dans les secrets GitHub Actions,
jamais dans un fichier. Seule adresse visible dans les builds : le contact de `privacy.html`, voulu.

### Les achats (chapitre 2)

Tout passe par une seule interface, `src/engine/purchases.ts` : l'état du produit (`purchasable`, `purchased`,
`pending`, `unavailable`), son prix, `buy()`, `restore()`, `onChange()`. L'identifiant du produit
(`AZURA_PRODUCT`) est le même que dans App Store Connect. Chaque build branche la sienne (`PURCHASES` dans `src/profile/`) :

| Build | Implémentation |
| --- | --- |
| `build:dev` | `src/purchases/fake.ts` : faux magasin (localStorage), interrupteur « Achats » dans le menu dev. |
| `build:app` | `src/purchases/storekit.ts` : l'emplacement de StoreKit, **pas encore activé** (bouton « Chapitre 2 · bientôt »). Les étapes pour l'activer sont en tête du fichier. |
| `build:demo` | aucune : la démo ne vend rien. |

Le prix n'est écrit qu'à un endroit (le faux magasin) ; sur l'App Store, c'est StoreKit qui le donne, dans la
devise du joueur. Le bouton « Restaurer les achats » (exigé par Apple) est sous la liste des chapitres.

### Langues (français, anglais)

Tout le texte affiché vient de dictionnaires, un dossier `lang/` par partie du jeu :
`src/engine/lang/` (interface), `src/chapters/vesper/lang/`, `src/chapters/azura/lang/`.

- `fr.ts` est la référence ; `en.ts` a **exactement la même forme** (mêmes clés, même nombre de répliques).
  TypeScript refuse de compiler s'il manque une clé, et `tests/i18n.test.ts` le vérifie aussi.
- Une réplique = une bulle : les scripts font `api.say(S().terminal)` au lieu d'écrire le texte.
- Un texte qui dépend d'un nombre est une fonction : `found: (n) => \`${n} découverte${n > 1 ? 's' : ''}\``.
- Les nombres affichés suivent la langue : `num(4211)` donne « 4 211 » ou « 4,211 », `num(47.2, 1)` « 47,2 » ou « 47.2 ».
- La langue : `?lang=en` dans l'adresse, sinon le choix du joueur (accueil ou pause), sinon celle de l'appareil
  (français si elle commence par `fr`, anglais sinon). Les sauvegardes ne contiennent aucun texte.
- Une constante de module qui contient du texte doit le lire à l'affichage (accesseur `get x() { … }`,
  ou `localized(…)`), sinon elle garde la langue du démarrage.
- `tests/no-french-outside-lang.test.ts` échoue si une chaîne française traîne hors de `lang/`
  (le menu développeur `?dev` reste en français et en est exempté).
- `node tools/check-dialog-fit.mjs` (après `npm run build`) vérifie que chaque bulle tient à 390 px de large :
  4 lignes au plus, ou autant que la version française.
- `privacy.html` contient les deux langues et affiche celle du jeu.

### Ajouter du contenu

1. Un indice : une entrée dans `CLUES` (`src/chapters/vesper/story.ts`), son titre et son texte dans `lang/fr.ts` et `lang/en.ts`.
2. Un objet sur la carte : une ligne dans `objects` (`src/chapters/vesper/maps.ts`) avec un `script`.
3. Le script, dans `SCRIPTS` : il fait parler le jeu (`api.say(S().monScript)`) et donne l'indice (`api.clue`) ;
   ses répliques vont dans `lang/fr.ts` et `lang/en.ts`, sous `s`.

### Vers l'App Store

Le même code sera emballé en appli iOS native avec Capacitor, puis compilé dans le cloud
(sans Mac) et distribué via TestFlight. Il faudra un compte Apple Developer.
