# Clips — filmer Vesper pour Shorts, TikTok et Reels

Des outils pour filmer le jeu tout seul (sans manette, sans geste à la main), puis monter un clip vertical
1080×1920 prêt à publier : sous-titres, carte de fin Afterglow Studio, son du jeu.

Rien ici ne part dans le jeu publié : le dossier `tools/clips` n'est pas copié dans `dist/`.

## En une commande

```sh
npm run build                                       # le jeu d'aujourd'hui, dans dist/
node tools/clips/edit.mjs tools/clips/clips/reveil.json
# → tools/clips/out/reveil-a.mp4 et reveil-b.mp4 (une vidéo par accroche)
```

`edit.mjs` filme les scènes qui ne l'ont pas encore été, puis monte le clip. Ajoutez `--fresh` pour tout refilmer
(après une modification du jeu ou de la scène), `--keep` pour garder les morceaux intermédiaires, `--sans-son` pour
une copie de plus sans piste son (`…-sans-son.mp4`, pour poser un son tendance depuis TikTok ou Instagram), `--zones`
pour la planche des zones sûres (`…-zones.png`).

Les trois clips d'exemple :

| Clip | Ce qu'on voit |
| --- | --- |
| `clips/reveil.json` | S'ouvre sur l'alerte « Take cover! », retour en arrière : le réveil, le terminal « 4,211 / 4,212 », la sortie, puis l'alerte à nouveau (la fin rejoint le début : la vidéo boucle). |
| `clips/pixel.json` | S'ouvre sur le héros qui s'effondre en pleine chaleur, retour en arrière : Pixel éteint, la batterie, Pixel qui se réveille, la vague, Pixel qui traîne le héros à l'abri. |
| `clips/avant-apres.json` | Le premier commit (`dbe4a74`) pendant 3 s, puis des plans rapides d'aujourd'hui, et l'écran partagé pour finir. |

Chaque clip a deux accroches (`"hooks"`) : publiez les deux versions et gardez celle qui retient le mieux.

Aucun ne montre la fin (la capsule 07, Azura) : gardez cette règle pour les clips suivants.

## Ce qu'il faut

- **Node 20+** et le jeu construit (`npm run build`).
- **Playwright** et son Chromium : `cd tools/clips && npm install && npx playwright install chromium`.
- **ffmpeg** (avec libx264) dans le `PATH` : `brew install ffmpeg`, `apt install ffmpeg` ou `winget install ffmpeg`.
- Une police : Arial Bold (macOS, Windows) ou DejaVu Sans Bold (Linux) est trouvée toute seule ; sinon
  `"font": "chemin/vers/police.ttf"` dans le clip. « VESPER » sur la carte de fin utilise `fonts/VT323-Regular.ttf`.

## Les trois outils

| Outil | Rôle |
| --- | --- |
| `run-scene.mjs` | Joue une **scène** (JSON) dans Chromium sans fenêtre et la filme : `out/<scène>/video.webm`, `audio.webm`, `capture.json` (repères de temps, position du héros). |
| `edit.mjs` | Monte un **clip** (JSON) avec ffmpeg : morceaux, vitesse, cadrage, sous-titres, carte de fin. Sortie H.264/AAC, CRF 20, preset veryfast. |
| `build-version.mjs` | Construit une ancienne version du jeu (git worktree dans `tools/clips/old/<sha>`), pour la filmer. |

```sh
node tools/clips/run-scene.mjs tools/clips/scenes/pixel.json --verbose   # filme une scène seule
node tools/clips/build-version.mjs dbe4a74                               # construit une ancienne version
node tools/clips/build-version.mjs --clean                               # retire les anciennes versions
```

`--verbose` affiche, après chaque étape, la carte, la case, la direction du héros et si un dialogue est ouvert :
c'est le plus rapide pour caler une scène. Une étape qui échoue est signalée (✗) sans perdre la vidéo.

## Le mode capture du jeu

`run-scene.mjs` ouvre le jeu avec `?capture`. On peut aussi l'ouvrir à la main :
`http://localhost:8080/?capture&lang=en&pad=0&zoom=3`.

| Paramètre | Effet |
| --- | --- |
| `capture` | Active le mode : cache le bouton DEV, expose `window.__capture`. |
| `pad=0` | Cache la croix et les boutons (l'écran de jeu prend toute la hauteur). |
| `zoom=N` | Fixe le zoom de la caméra (pixels écran par pixel du jeu). |
| `lang=fr` / `en` | La langue (comme en dehors du mode capture). |

`window.__capture`, depuis la console ou une étape `call` / `eval` :

| Fonction | |
| --- | --- |
| `start(chapitre)`, `resume(chapitre)` | Nouvelle partie / reprise (`'vesper'` ou `'azura'`). |
| `skipIntro()` | Saute l'intro (ferme le dialogue, lance la musique). |
| `state()` | `{ chapter, map, x, y, dir, moving, locked, dialog, heat, flags, items }`. |
| `hero()`, `dialogOpen()`, `dialogTyping()` | Position du héros ; un dialogue est ouvert ; une ligne s'écrit encore. |
| `warp(carte, x, y, dir?, fondu?)` | Téléporte le héros. |
| `flags(ajout, retrait?)`, `items(ajout, retrait?)`, `clues(ajout)` | Prépare l'état de la partie. |
| `useItem(id)` | Utilise un objet du sac, comme depuis le journal. |
| `startHeat(type?, force?)` | Lance une vague de chaleur. |
| `replayMemory(n)` | Rejoue un souvenir. |
| `zoom(z)`, `pad(visible)`, `lang(l)` | Réglages à chaud. |
| `screenRect()`, `heroRect()` | Rectangles à l'écran (pour le cadrage). |

## Écrire une scène

Une scène est une suite d'actions de joueur. Exemple (`scenes/pixel.json`, raccourci) :

```json
{
  "lang": "en",
  "pad": false,
  "setup": {
    "start": "new",
    "chapter": "vesper",
    "skipIntro": true,
    "flags": ["firstOutside", "wave1Done", "batteryFound"],
    "items": ["battery"],
    "warp": ["vesper", 27, 7, "left"]
  },
  "steps": [
    { "mark": "approche" },
    { "path": "L3" },
    { "face": "left" },
    { "press": "a" },
    { "dialog": "end" },
    { "mark": "batterie" },
    { "call": "useItem", "args": ["battery"] },
    { "dialog": "end", "readMs": 1200 },
    { "path": "R2 D3 R3", "pause": 30 },
    { "mark": "end" }
  ]
}
```

**En tête**

| Champ | Défaut | |
| --- | --- | --- |
| `lang` | langue de l'appareil | `"fr"` ou `"en"`. |
| `pad` | `true` | `false` cache la manette. |
| `zoom` | celui du jeu | Zoom de la caméra (3 = plus serré). |
| `viewport` | `[540, 1168]` | Taille de la page filmée (un téléphone ×1,4). |
| `boot` | `800` | Attente (ms) après le chargement. |
| `tail` | `500` | Attente (ms) après la dernière étape. |
| `version` | — | Un commit à filmer à la place d'aujourd'hui (voir plus bas). |
| `dist` | `dist/` | Un autre dossier construit. |
| `query` | — | Paramètres d'URL en plus. |

**`setup`** (avant la première étape) : `click` (un sélecteur à cliquer, ex. `"#btn-new"`), `start` (`"new"` ou
`"resume"`), `chapter`, `skipIntro`, `flags`, `items`, `clues`, `warp` (`[carte, x, y, dir]`).

**Les étapes**

| Étape | |
| --- | --- |
| `{ "mark": "nom" }` | Un repère de temps (et la position du héros), utilisable dans le clip. `end` est ajouté à la fin s'il manque. |
| `{ "wait": 500 }` | Attendre (ms). |
| `{ "move": "right", "tiles": 3 }` | Marcher case par case : la touche reste enfoncée jusqu'à la case visée, sans la dépasser. |
| `{ "path": "R3 D2 L", "pause": 100 }` | Plusieurs déplacements (U, D, L, R, suivis d'un nombre de cases). |
| `{ "face": "up" }` | Se tourner sans bouger. |
| `{ "press": "a", "hold": 60 }` | Appuyer sur une touche : `a` (Espace), `up`, `down`, `left`, `right`, ou une touche du clavier. |
| `{ "dialog": "end", "readMs": 900, "perChar": 28 }` | Lire le dialogue jusqu'au bout : chaque ligne s'écrit, reste le temps d'être lue (au moins `readMs`, ou `perChar` ms par lettre), puis A. `"lines": 1` s'arrête plus tôt, sans appuyer sur A. |
| `{ "waitFor": "window.__capture.state().heat === 'wave'", "timeout": 30000 }` | Attendre qu'une condition soit vraie. |
| `{ "call": "useItem", "args": ["battery"] }` | Appeler une fonction de `window.__capture`. |
| `{ "eval": "…" }` | Exécuter du JavaScript dans la page. |
| `{ "type": "4212" }`, `{ "click": "#sel" }` | Taper du texte, cliquer un élément. |

Pour trouver les cases : `--verbose` donne la position du héros après chaque étape, et
`window.__capture.state()` à tout moment depuis la console. Le son du jeu (WebAudio) est enregistré avec l'image quand la version du jeu en a.

## Ce qui fait un bon clip

- **La première seconde décide.** Ouvrez sur le moment le plus fort (l'alerte, la chute), avec l'accroche en gros,
  puis un carton « Earlier… » et l'histoire. Jamais d'écran noir ni de dialogue au début.
- **Une accroche qui pose une question**, pas une description : « Everyone left this city. Except me. » plutôt que
  « I wake up in a lab. »
- **Coupez toutes les 1,5 à 3 s**, accélérez les attentes (`speed` 3 ou 4), marquez les coupes (`flash`).
- **Cadrez serré** (`"crop": "follow"`) : sur un téléphone, le héros doit se voir. Gardez `"screen"` quand
  l'interface compte (le compte à rebours de la chaleur).
- **15 à 25 s**, une fin courte posée sur l'image (`"style": "overlay"`), et si possible une fin qui rejoint le début.
- **Des sous-titres qu'on lit sans le son** : courts, un ou deux mots clés en `*étoiles*`.
- **Un impact par moment fort** (`punch` quand Pixel se réveille, `shake` quand le héros tombe), pas plus :
  s'il y en a partout, plus rien ne frappe.
- **Rien sous l'interface des réseaux** : lancez avec `--zones` et regardez la planche.
- **La musique tendance s'ajoute dans l'appli** (TikTok, Instagram) au moment de publier : elles favorisent leurs
  propres sons. Prenez alors la version `--sans-son`, ou gardez le son du jeu en dessous.
- **Rien de la fin du jeu** : ni la capsule 07, ni Azura.

## Sous-titres, impacts, son, zones sûres

**Sous-titres animés.** Chaque `sub` arrive mot à mot, dans la police du jeu (VT323), par groupes de deux lignes
au plus : le mot en cours en orange avec un petit rebond, les autres en crème, contour violet. `*mot*` en fait un
mot clé (turquoise au moment où il arrive, puis orange, rebond plus fort). Le rythme suit la longueur des mots et
s'étale sur la durée du sous-titre. `"captions": "static"` (dans le clip ou un morceau) remet l'ancienne bande fixe.

**Impacts.** Dans un morceau, `at` est un repère de la scène ou des secondes du morceau :
- `"punch": { "at": "reveille+0.15", "zoom": 1.35, "dur": 0.6 }` : un zoom sec, pixels nets (`x`, `y` pour viser) ;
- `"shake": { "at": "chute", "dur": 0.45, "amp": 16 }` : la caméra tremble et se calme ;
- `"ramp": [{ "to": "chute-1.2", "speed": 4 }]` avec `"speed": 0.6` : vite jusqu'au repère, puis au ralenti
  jusqu'à `to`, sans coupe (le son suit).
Un tableau pour en mettre plusieurs.

**Son.** Des bruitages rétro sont ajoutés tout seuls, synthétisés (aucun fichier, aucun droit) : un « pop » quand
l'accroche apparaît, un souffle sur les `flash` et les cartons, un coup sourd sur `punch` et `shake`, deux notes
8 bits sur la fin. `"sfx": false` les coupe, `"sfx": { "volume": 0.6 }` les règle ; `"capTick": true` ajoute un
petit clic à chaque groupe de sous-titres. Puis tout est calé à **−14 LUFS** (le niveau de TikTok, Reels et
Shorts), crêtes à −1 dB mesurées sur le fichier fini : les clips d'avant étaient 10 dB trop bas.
Une musique : `"music": { "file": "son.mp3", "volume": 0.8, "from": 12, "gameVolume": 0.4 }` (bouclée, fondue,
le son du jeu passe en dessous).

**Zones sûres.** À chaque montage, l'outil vérifie que chaque texte reste hors de ce que TikTok et Instagram
cachent (les onglets en haut, la légende en bas au-delà de 1500 px, les boutons à droite) et que deux textes ne se
superposent pas ; il le signale sinon (« ⚠ »). Avec `--zones`, il écrit `<clip>-zones.png` : une image par texte,
les zones cachées en rouge.

## Le style « écran »

Par défaut, chaque clip est monté dans un écran rétro posé sur un décor animé : ciel de coucher de soleil tramé, étoiles, ville en ruine, poussière. Tout est dessiné par le code (`style.mjs`), il n'y a aucune image venue d'ailleurs.

- **L'accroche** s'écrit lettre par lettre dans une boîte de dialogue, comme dans le jeu, avec un petit bruit de frappe.
- **Les entrées** se font en pixels : l'image passe de gros pixels à nette en 0,2 s. Pour une coupe franche, mettre `"transition": "cut"` sur le morceau.
- **Pixel, la mascotte,** est assis sur le cadre. Il s'étonne tout seul (« ! ») à chaque `punch` et `shake`. On peut le faire réagir à la main :
  - `"react": "heart"` ;
  - `"react": { "at": "reveille", "kind": "?", "dur": 1 }` ;
  - une liste de réactions ;
  - `"react": false` pour qu'il reste tranquille.

  Les réactions possibles sont `!`, `?`, `heart` et `…`.
- **La barre de progression** en haut de l'écran se remplit sur toute la durée du clip, pour que les gens restent jusqu'au bout.
- **La carte de fin** se joue dans l'écran : le « A », VESPER, le slogan, « Free demo · link in bio » (`cta`), puis le compte.

Réglages du clip :
- `"style": "plein"` revient à l'ancien plein écran ;
- `"mascot": false` enlève Pixel ;
- `"progress": false` enlève la barre.

Le décor et le cadre sont calculés une fois, puis gardés dans `out/.style/`.

### Le format « Pixel par pixel »

Un morceau `draw` dessine un sprite du jeu case par case sur une grille d'éditeur, avec un « bip » par pixel (plus aigu pour les couleurs claires). Ensuite, le sprite prend vie. Les sprites sont lus dans le jeu lui-même (`sprites.mjs`, depuis `dist/`). Il n'y a rien à filmer :

```json
{ "draw": { "sprite": "dogRight", "alive": ["dogRight", "dogRightWalk", "dogRightHappy"], "draw": 4.5, "hold": 1.6 } }
```

- `draw` est la durée du dessin (en s) ;
- `hold` est la durée de l'animation vivante ;
- `cell` est la taille d'une case.

Exemple complet : `clips/pixel-par-pixel.json`. Il montre le dessin de Pixel, puis son réveil dans le jeu, puis la carte de fin, en 12 s.

## Écrire un clip

```json
{
  "scenes": { "jeu": "../scenes/pixel.json" },
  "hooks": ["My robot dog just saved my life.", "In this city, the sun kills. He knows."],
  "segments": [
    { "from": "chute-0.9", "to": "chute+2.6", "crop": "follow", "zoom": 4, "hook": { "text": "", "to": 3.5 } },
    { "card": "A few minutes earlier…", "duration": 0.8 },
    { "from": "approche", "to": "eteint+1", "crop": "follow", "zoom": 4, "speed": 1.3, "flash": true, "sub": "I found him *switched* *off.*" },
    { "from": "reveille", "to": "suit+2.5", "crop": "follow", "zoom": 5, "punch": { "at": "reveille+0.15" }, "sub": "He *woke* *up.*" },
    { "from": "vague-3", "to": "chute", "crop": "follow", "ramp": [{ "to": "chute-1.2", "speed": 4 }], "speed": 0.6, "sub": "Then the *heat* came. No shade." }
  ],
  "endCard": { "style": "overlay", "duration": 2 }
}
```

| Champ du clip | |
| --- | --- |
| `scenes` | Les scènes utilisées, par nom (chemins relatifs au clip). Filmées dans `out/<clip>-<nom>/`. |
| `scenes` (prise déjà filmée) | `{ "capture": "dossier" }` : un dossier avec `video.webm`, `audio.webm` et `capture.json`, filmé ailleurs (ex. les mini-projets d'`afterglow-lab`, `tools/film.mjs`). |
| `brand` | Le nom gravé sous l'écran (`"VESPER"` par défaut, `"AFTERGLOW"` pour les clips hors Vesper). |
| `segments` | Les morceaux, dans l'ordre. |
| `hooks` | Plusieurs accroches : une vidéo par accroche (`<clip>-a.mp4`, `<clip>-b.mp4`…). Chacune remplace le texte du premier `hook` des morceaux. |
| `endCard` | `{ title, slogan, cta, handle, duration }` : « A » orange en pixels, VESPER, le slogan, @afterglowstudiodev, sur une carte à part (3 s). Avec `"style": "overlay"`, la même chose en bandeau sur les dernières secondes du dernier morceau (`duration` 2, `y` 1060) : la vidéo ne s'arrête pas. `false` pour s'en passer. |
| `output` | Le fichier produit (défaut : `tools/clips/out/<clip>.mp4`). |
| `audio`, `volume`, `audioShift` | `false` pour couper le son ; volume ; décalage du son en secondes si besoin. |
| `font` | Une police pour les textes (accroches, cartons). |
| `captions`, `capSize`, `capY`, `capTick` | Sous-titres : `"animated"` (défaut) ou `"static"` ; taille (120) ; hauteur du centre (1330) ; clic par groupe. |
| `sfx`, `music`, `lufs` | Bruitages (`false`, `{ volume }`) ; musique (voir plus haut) ; volume visé (−14). |

| Champ d'un morceau | |
| --- | --- |
| `source` | La scène (la première si absent). |
| `from`, `to` | Secondes ou repères : `"terminal"`, `"terminal+1.5"`, `"end-2"`. |
| `speed` | Vitesse (2 = deux fois plus vite, le son suit). |
| `crop` | `"screen"` (tout l'écran de jeu ×2, par défaut) ; `"follow"` (un cadre qui suit le héros en glissant, `zoom` 3 par défaut, `smooth` 0,8 s de lissage) ; `"hero"` (serré et fixe, `zoom` 4, `heroMark` pour le repère où prendre la position) ; ou `{ "x", "y", "w", "h" }`. `heroOffset` (px) décale le cadre vers le bas. |
| `hook` | L'accroche : gros texte en haut, de 0 à 2,5 s (`{ "text", "to", "y", "size" }`, `y` 400). |
| `sub` | Un sous-titre, animé mot à mot (`*mot*` : mot clé). `subs: [{ "text", "from", "to", "color" }]` pour plusieurs (secondes du morceau). `subY` pour le placer. |
| `punch`, `shake`, `ramp` | Les impacts (voir plus haut). |
| `label` | Un titre orange en haut (ex. `"DAY 1"`, `"TODAY"`). |
| `flash` | Un éclair blanc à l'entrée du morceau (`true`, ou une durée). |
| `hold` | Fige la dernière image (s). |
| `fadeIn`, `fadeOut` | Fondus (s), image et son. |
| `audio`, `volume` | Couper ou régler le son de ce morceau. |

Deux morceaux particuliers :

- **Un carton** : `{ "card": "Earlier…", "duration": 0.7 }`, un texte seul sur fond violet (`"color": "white"` pour un
  fond blanc, `"textColor": "orange"`).
- **Un écran partagé** : `{ "split": [prise du haut, prise du bas], "flash": true }`, chaque prise avec ses
  `source`, `from`, `to`, `crop`, `label` (les étiquettes se placent de part et d'autre du séparateur). Le son vient de la prise du bas (`"audioFrom": 0` pour celle du haut).

Le cadre `follow` s'appuie sur la position du héros que `run-scene.mjs` note dix fois par seconde (`track` dans
`capture.json`) : refilmez avec `--fresh` une scène filmée avant cet ajout.

## Filmer une ancienne version

`"version": "dbe4a74"` dans une scène suffit : `build-version.mjs` extrait ce commit avec `git worktree` dans
`tools/clips/old/<sha>`, le construit une fois (il réutilise `node_modules` du dépôt), et la scène le filme.
Les anciennes versions n'ont pas `window.__capture` : seules les touches marchent (`move` se fait alors à la durée,
`dialog` attend que la boîte se ferme pour de bon), et `setup.click` lance la partie (`"#btn-new"`).
Voir `scenes/premier-commit.json` et `clips/avant-apres.json`.

`tools/clips/out/` et `tools/clips/old/` sont ignorés par git.
