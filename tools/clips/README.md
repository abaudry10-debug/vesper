# Clips — filmer Vesper pour Shorts, TikTok et Reels

Des outils pour filmer le jeu tout seul (sans manette, sans geste à la main), puis monter un clip vertical
1080×1920 prêt à publier : sous-titres, carte de fin Afterglow Studio, son du jeu.

Rien ici ne part dans le jeu publié : le dossier `tools/clips` n'est pas copié dans `dist/`.

## En une commande

```sh
npm run build                                       # le jeu d'aujourd'hui, dans dist/
node tools/clips/edit.mjs tools/clips/clips/reveil.json
# → tools/clips/out/reveil.mp4
```

`edit.mjs` filme les scènes qui ne l'ont pas encore été, puis monte le clip. Ajoutez `--fresh` pour tout refilmer
(après une modification du jeu ou de la scène), `--keep` pour garder les morceaux intermédiaires.

Les trois clips d'exemple :

| Clip | Ce qu'on voit |
| --- | --- |
| `clips/reveil.json` | Le réveil : l'intro, les capsules, le terminal « 4,211 / 4,212 », la sortie, la vague de chaleur. |
| `clips/pixel.json` | Pixel éteint, on branche la batterie, Pixel suit le héros. |
| `clips/avant-apres.json` | Le premier commit (`dbe4a74`) contre aujourd'hui. |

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

## Écrire un clip

```json
{
  "scenes": { "jeu": "../scenes/pixel.json" },
  "segments": [
    { "from": "approche", "to": "batterie", "crop": "hero", "speed": 1.3, "fadeIn": 0.4, "sub": "A robot dog. Switched off." },
    { "from": "batterie", "to": "end", "crop": "screen", "fadeOut": 0.4, "sub": "Meet Pixel." }
  ],
  "endCard": { "slogan": "Nobody left in the city. Almost." }
}
```

| Champ du clip | |
| --- | --- |
| `scenes` | Les scènes utilisées, par nom (chemins relatifs au clip). Filmées dans `out/<clip>-<nom>/`. |
| `segments` | Les morceaux, dans l'ordre. |
| `endCard` | `{ title, slogan, handle, duration }` : « A » orange en pixels, VESPER, le slogan, @afterglowstudiodev (3 s). `false` pour s'en passer. |
| `output` | Le fichier produit (défaut : `tools/clips/out/<clip>.mp4`). |
| `audio`, `volume`, `audioShift` | `false` pour couper le son ; volume ; décalage du son en secondes si besoin. |
| `font` | Une police pour les textes. |

| Champ d'un morceau | |
| --- | --- |
| `source` | La scène (la première si absent). |
| `from`, `to` | Secondes ou repères : `"terminal"`, `"terminal+1.5"`, `"end-2"`. |
| `speed` | Vitesse (2 = deux fois plus vite, le son suit). |
| `crop` | `"screen"` (tout l'écran de jeu ×2, par défaut), `"hero"` (serré sur le héros, `zoom` 4 par défaut, `heroMark` pour le repère où prendre sa position, `heroOffset` en px), ou `{ "x", "y", "w", "h" }`. |
| `sub` | Un sous-titre : texte clair sur bande `#140B22`. `subs: [{ "text", "from", "to" }]` pour plusieurs (secondes du morceau). `subY` (1480) et `subSize` (56) pour le placer. |
| `label` | Un titre orange en haut (ex. `"DAY 1"`, `"TODAY"`). |
| `fadeIn`, `fadeOut` | Fondus (s), image et son. |
| `audio`, `volume` | Couper ou régler le son de ce morceau. |

## Filmer une ancienne version

`"version": "dbe4a74"` dans une scène suffit : `build-version.mjs` extrait ce commit avec `git worktree` dans
`tools/clips/old/<sha>`, le construit une fois (il réutilise `node_modules` du dépôt), et la scène le filme.
Les anciennes versions n'ont pas `window.__capture` : seules les touches marchent (`move` se fait alors à la durée,
`dialog` attend que la boîte se ferme pour de bon), et `setup.click` lance la partie (`"#btn-new"`).
Voir `scenes/premier-commit.json` et `clips/avant-apres.json`.

`tools/clips/out/` et `tools/clips/old/` sont ignorés par git.
