import { isMuted, playTheme, resumeAudio, setMuted, sfx, unlock } from './engine/audio.js';
import { ch, setChapter } from './engine/chapter.js';
import { Game, view } from './engine/game.js';
import { AZURA, CHAPTERS, PURCHASES, captureZoom, installTools } from './profile/index.js';
import { AZURA_PRODUCT } from './engine/purchases.js';
import { chapterDone } from './engine/legacy.js';
import { onPress, releaseAll, setupInput } from './engine/input.js';
import { relayoutTitleScene, setTitleScene, startTitleScene, stopTitleScene, playTitleIntro, skipTitleIntro, titleIntroPlaying } from './engine/title.js';
import * as ui from './engine/ui.js';
import { LANGS, lang, onLang, setLang } from './engine/i18n.js';
import { UI, applyStaticText } from './engine/lang/index.js';
import en from './engine/lang/en.js';
import fr from './engine/lang/fr.js';

// les chapitres de ce build (src/profile/) : le chapitre 1, et Azura sauf dans la démo
const vesper = CHAPTERS[0];
const azura = AZURA;
const isAzura = (c: { id: string }) => !!azura && c.id === azura.id;
setChapter(vesper);

const $ = (id: string) => document.getElementById(id)!;

const canvas = $('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
let game = new Game(ctx);

// La vue remplit la zone de jeu (tout l'écran à l'horizontale, le haut de l'écran
// à la verticale), avec des pixels nets : environ 12 cases sur le petit côté.
function resize() {
  const screen = $('screen');
  const w = screen.clientWidth || window.innerWidth;
  const h = screen.clientHeight || window.innerHeight;
  const scale = captureZoom() || Math.max(1, Math.floor(Math.min(w, h) / (11.5 * 16)));
  view.w = Math.ceil(w / scale);
  view.h = Math.ceil(h / scale);
  view.padBottom = 0;
  canvas.width = view.w;
  canvas.height = view.h;
  canvas.style.width = `${view.w * scale}px`;
  canvas.style.height = `${view.h * scale}px`;
}
// Après une rotation, l'iPhone change la taille de l'écran un peu après l'événement :
// on surveille directement la zone de jeu, et on recalcule aussi juste après la rotation.
window.addEventListener('resize', resize);
window.addEventListener('resize', () => window.setTimeout(relayoutTitleScene, 50));
window.visualViewport?.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => {
  for (const ms of [100, 300, 700]) window.setTimeout(resize, ms);
});
if ('ResizeObserver' in window) new ResizeObserver(() => resize()).observe($('screen'));

// Le son ne peut démarrer qu'après un geste : premier contact avec la page.
// Les navigateurs (surtout sur iPhone) n'autorisent le son qu'après un vrai geste :
// on tente de le lancer dès le premier toucher, n'importe où sur l'écran.
for (const ev of ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown']) window.addEventListener(ev, unlock, { capture: true });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) resumeAudio();
});

// ---------- son ----------
function refreshSoundLabels() {
  const label = isMuted() ? UI().pause.soundOff : UI().pause.soundOn;
  const b = document.getElementById('btn-sound');
  if (b) b.textContent = label;
  $('pause-sound').textContent = label;
}
function toggleSound() {
  setMuted(!isMuted());
  refreshSoundLabels();
  sfx.select();
}
document.getElementById('btn-sound')?.addEventListener('click', toggleSound);
$('pause-sound').addEventListener('click', toggleSound);
refreshSoundLabels();

// ---------- langue ----------
// Sur l'accueil, un petit bouton propose l'autre langue (écrit dans cette langue) ; dans la pause,
// « Langue : Français » passe à la suivante. Le choix est mémorisé.
const nextLang = () => LANGS[(LANGS.indexOf(lang()) + 1) % LANGS.length];
function refreshLangLabels() {
  const other = nextLang();
  const b = $('btn-lang');
  b.textContent = (other === 'fr' ? fr : en).langName;
  b.setAttribute('lang', other);
  $('pause-lang').textContent = UI().langLabel(UI().langName);
}
function cycleLang() {
  sfx.select();
  setLang(nextLang());
}
$('btn-lang').addEventListener('click', cycleLang);
$('pause-lang').addEventListener('click', cycleLang);
onLang(() => {
  refreshLangLabels();
  refreshSoundLabels();
  if (!title.hidden) refreshTitle();
  if (!$('chapters').hidden) renderChapters();
});
applyStaticText();
refreshLangLabels();

// ---------- écran titre ----------
// L'accueil montre un chapitre à la fois (le chapitre 1 par défaut) : son illustration, son titre,
// Commencer ou Continuer, Nouvelle partie (qui écrase l'ancienne). « Chapitres » ouvre une fenêtre avec
// un gros bouton par chapitre, pour changer. Azura est payant : tant qu'il n'est pas acheté, on propose
// de l'acheter (achat simulé pour l'instant).
const title = $('title');
type Chap = typeof vesper;
const INFO: Record<string, { readonly num: string; readonly name: string; readonly tag: string }> = {};
CHAPTERS.forEach((c, i) => {
  const id = c.id as keyof ReturnType<typeof UI>['chapterInfo'];
  INFO[c.id] = {
    get num() { return UI().title.chapter(i + 1); },
    get name() { return UI().chapterInfo[id].name; },
    get tag() { return UI().chapterInfo[id].tag; },
  };
});
/** Du texte sur plusieurs lignes (\n), sans HTML. */
function setLines(el: HTMLElement, text: string) {
  el.textContent = '';
  text.split('\n').forEach((line, i) => {
    if (i) el.appendChild(document.createElement('br'));
    el.appendChild(document.createTextNode(line));
  });
}
const store = {
  get(k: string) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* rien */
    }
  },
};
// Les achats : tout passe par PURCHASES (src/engine/purchases.ts), jamais par une clé ou un prix écrits ici.
const shop = () => PURCHASES?.state(AZURA_PRODUCT) ?? 'unavailable';
const owned = () => shop() === 'purchased';
const selected = (): Chap => CHAPTERS.find((c) => c.id === store.get('vesper.selected')) ?? vesper;
function saveOf(c: Chap): { flags: string[] } | null {
  try {
    const raw = localStorage.getItem(c.saveKey);
    return raw ? (JSON.parse(raw) as { flags: string[] }) : null;
  } catch {
    return null;
  }
}
function progressText(c: Chap): string {
  const sv = saveOf(c);
  if (!sv) return '';
  if (isAzura(c)) return UI().title.day([5, 4, 3, 2].find((n) => sv.flags?.includes(`jour${n}`)) ?? 1);
  return UI().title.inProgress;
}

function refreshTitle() {
  const c = selected();
  const az = isAzura(c);
  title.classList.toggle('theme-azura', az);
  setTitleScene(az ? 'azura' : 'vesper');
  $('title-chap').textContent = `${INFO[c.id].num} · ${INFO[c.id].name}`;
  setLines($('title-tag'), INFO[c.id].tag);
  const locked = az && !owned();
  const sv = saveOf(c);
  const buy = $('btn-buy') as HTMLButtonElement;
  buy.hidden = !locked;
  ($('btn-play') as HTMLButtonElement).hidden = locked;
  ($('btn-new') as HTMLButtonElement).hidden = locked || !sv;
  $('btn-play-label').textContent = sv ? UI().title.continue : UI().title.start;
  if (locked) {
    const st = shop();
    buy.disabled = st !== 'purchasable';
    buy.textContent = st === 'unavailable' ? UI().title.buySoon : UI().title.buyChapter2(PURCHASES!.price(AZURA_PRODUCT));
  }
  $('btn-play-sub').textContent = sv ? progressText(c) : '';
}

function showTitle() {
  setChapter(vesper);
  title.hidden = false;
  $('chapters').hidden = true;
  startTitleScene($('title-bg') as HTMLCanvasElement);
  refreshTitle();
  playTheme('title');
}

function wireGame() {
  game.onFinished = () => {
    const finished = ch().id;
    Game.clearSave();
    if (finished === vesper.id && azura) bridgeToAzura();
    else showTitle();
  };
}

/** Le passage du chapitre 1 au 2 : la caméra descend du fond de l'espace jusqu'à l'accueil d'Azura,
 *  puis les textes et les boutons apparaissent. L'accueil reste ensuite sur Azura par défaut. */
function bridgeToAzura() {
  if (!azura) return;
  store.set('vesper.selected', azura.id);
  showTitle();
  playTheme('azuraJoie');
  title.classList.add('intro');
  void playTitleIntro(12).then(() => title.classList.remove('intro'));
}
title.addEventListener('pointerdown', () => {
  if (titleIntroPlaying()) skipTitleIntro();
});

function startNew() {
  Game.clearSave();
  game = new Game(ctx);
  wireGame();
  title.hidden = true;
  $('chapters').hidden = true;
  stopTitleScene();
  game.blackout = true;
  playTheme('none');
  ch().begin(game);
}

function continueGame() {
  sfx.select();
  game = new Game(ctx);
  wireGame();
  if (!game.load()) return startNew();
  title.hidden = true;
  $('chapters').hidden = true;
  stopTitleScene();
  game.startMusic();
  ui.showPlace(game.map.name);
}

/** Lancer le chapitre choisi : on prévient si on lance Azura sans avoir fini le chapitre 1. */
function play(fresh: boolean) {
  const c = selected();
  const go = () => {
    setChapter(c);
    if (fresh) startNew();
    else if (Game.hasSave()) continueGame();
    else startNew();
  };
  if (azura && isAzura(c) && !chapterDone(vesper.id) && !saveOf(azura)) {
    return ui.confirm(
      UI().chapters.azuraFirst,
      () => {
        store.set('vesper.selected', vesper.id);
        refreshTitle();
      },
      go,
      UI().chapters.azuraFirstChoices,
    );
  }
  go();
}

$('btn-play').addEventListener('click', () => {
  sfx.select();
  play(false);
});
$('btn-new').addEventListener('click', () => {
  sfx.select();
  const c = selected();
  ui.confirm(UI().chapters.overwrite(INFO[c.id].name), () => play(true), undefined, UI().chapters.overwriteChoices);
});
$('btn-buy').addEventListener('click', () => {
  if (!PURCHASES || shop() !== 'purchasable') return;
  sfx.select();
  void PURCHASES.buy(AZURA_PRODUCT).then((ok) => {
    if (ok) sfx.success();
    refreshTitle();
  });
});

// ---------- la fenêtre des chapitres : un gros bouton par chapitre ----------
function drawThumb(cv: HTMLCanvasElement, id: string) {
  const c = cv.getContext('2d')!;
  const R = (x: number, y: number, w: number, h: number, col: string) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };
  if (id === vesper.id) {
    ['#2a1430', '#5a2238', '#a8402c', '#e8742c', '#ffb050'].forEach((col, i) => R(0, i * 6, 48, 6, col));
    R(30, 18, 8, 8, '#ffd45e');
    R(31, 17, 6, 10, '#ffd45e');
    for (const [x, w, h] of [[0, 6, 10], [5, 5, 16], [11, 7, 12], [19, 4, 18], [24, 8, 9], [33, 5, 14], [39, 9, 11]] as const) R(x, 30 - h, w, h, '#2a1426');
    R(0, 28, 48, 2, '#5a2a1a');
    R(22, 26, 3, 3, '#5ff0e0');
  } else {
    ['#0e1430', '#1e2050', '#3a2a6a', '#6a3a7a'].forEach((col, i) => R(0, i * 5, 48, 5, col));
    for (const [x, y] of [[4, 3], [14, 8], [40, 5], [28, 2], [44, 12]] as const) R(x, y, 1, 1, '#d8fffa');
    R(10, 5, 5, 5, '#f4f4ff'); R(11, 4, 3, 7, '#f4f4ff'); R(9, 6, 7, 3, '#f4f4ff');
    R(16, 9, 2, 2, '#b8a8e8');
    for (const [x, w, h] of [[2, 6, 5], [9, 5, 7], [16, 7, 4], [26, 6, 6], [34, 5, 8], [41, 6, 5]] as const) R(x, 20 - h, w, h, '#c8c4e0');
    R(30, 9, 1, 11, '#2a2040'); R(29, 8, 3, 1, '#5ff0e0');
    R(0, 20, 48, 10, '#1e7a8a');
    for (const [x, y] of [[5, 22], [18, 25], [33, 23], [40, 27]] as const) R(x, y, 4, 1, '#82efe3');
  }
}

// un petit cadenas en pixels, discret : le chapitre n'est pas inclus, sans afficher de prix ici
const LOCK = () => `<span class="lock-tag" aria-label="${UI().chapters.locked}"><svg viewBox="0 0 7 8" width="14" height="16" shape-rendering="crispEdges">
  <path d="M2 0h3v1h1v3h-1v-3h-3v3h-1v-3h1z" fill="currentColor"/>
  <path d="M0 3h7v5h-7z" fill="currentColor"/><path d="M3 5h1v2h-1z" fill="#123"/></svg></span>`;

function renderChapters() {
  const list = $('chapters-list');
  list.innerHTML = '';
  for (const c of CHAPTERS) {
    const az = isAzura(c);
    const sv = saveOf(c);
    const done = chapterDone(c.id);
    const b = document.createElement('button');
    b.className = `chap-pick${az ? ' azura' : ''}${selected().id === c.id ? ' on' : ''}`;
    const T = UI().chapters;
    const state = sv ? T.inProgress(progressText(c)) : done ? T.done : az && !owned() ? (shop() === 'unavailable' ? T.soon : T.locked) : T.notStarted;
    b.innerHTML = `<canvas class="chap-thumb" width="48" height="30"></canvas>
      <span class="chap-txt"><span class="chap-num">${INFO[c.id].num}</span><span class="chap-name">${INFO[c.id].name}</span><span class="chap-state">${state}</span></span>
      ${az ? (owned() ? `<span class="owned-tag">${T.owned}</span>` : LOCK()) : ''}`;
    drawThumb(b.querySelector('canvas')!, c.id);
    b.addEventListener('click', () => {
      sfx.select();
      store.set('vesper.selected', c.id);
      $('chapters').hidden = true;
      refreshTitle();
    });
    list.appendChild(b);
  }
  // « Restaurer les achats » : exigé par l'App Store pour tout achat non consommable
  const shopNow = PURCHASES;
  if (shopNow && shop() !== 'unavailable') {
    const r = document.createElement('button');
    r.className = 'menu small restore-btn';
    r.textContent = UI().chapters.restore;
    r.addEventListener('click', () => {
      sfx.select();
      r.disabled = true;
      void shopNow.restore().then((n) => {
        ui.toast(n ? UI().chapters.restored : UI().chapters.restoreNone);
        renderChapters();
        refreshTitle();
      });
    });
    list.appendChild(r);
  }
}
// un achat, une restauration, le prix arrivé de la boutique, l'outil de dev : l'accueil et la fenêtre des chapitres suivent
PURCHASES?.onChange(() => {
  if (!title.hidden) refreshTitle();
  if (!$('chapters').hidden) renderChapters();
});
// La démo n'a qu'un chapitre : pas de liste à montrer.
$('btn-chapters').hidden = CHAPTERS.length < 2;
$('btn-chapters').addEventListener('click', () => {
  sfx.select();
  renderChapters();
  $('chapters').hidden = false;
});
$('chapters-close').addEventListener('click', () => {
  sfx.select();
  $('chapters').hidden = true;
});

// ---------- pause ----------
const pause = $('pause');
function openPause() {
  if (game.blackout) return;
  releaseAll();
  sfx.select();
  $('pause-status').textContent = '';
  $('pause-status').classList.remove('error');
  pause.hidden = false;
}
function closePause() {
  pause.hidden = true;
}
$('pause-resume').addEventListener('click', closePause);
$('pause-quit').addEventListener('click', () => {
  const status = $('pause-status');
  if (game.saveVerified()) {
    status.classList.remove('error');
    status.textContent = UI().pause.saved;
    sfx.clue();
    window.setTimeout(() => {
      closePause();
      ui.fade(showTitle);
    }, 700);
  } else {
    status.classList.add('error');
    status.textContent = UI().pause.saveFailed;
    ui.confirm(UI().pause.quitAnyway, () => {
      closePause();
      ui.fade(showTitle);
    });
  }
});

// ---------- autres boutons ----------
$('journal-close').addEventListener('click', () => ui.setJournal(false));
$('memory').addEventListener('click', () => ui.memoryInput());
$('bag-close').addEventListener('click', () => ui.setBag(false));
$('viewer-close').addEventListener('click', () => ui.closeViewer());
$('switches-close').addEventListener('click', () => ui.closeSwitches());
$('dialog').addEventListener('pointerdown', (ev) => {
  ev.preventDefault();
  ui.advanceDialog();
});

// ---------- routage des boutons ----------
onPress((b) => {
  if (!$('confirm').hidden) return;
  if (!title.hidden) {
    if (!$('chapters').hidden) {
      if (b === 'b' || b === 'menu') $('chapters').hidden = true;
      return;
    }
    if (titleIntroPlaying()) return skipTitleIntro();
    if (title.classList.contains('intro')) return;
    if (b === 'a') ($('btn-play') as HTMLButtonElement).click();
    return;
  }
  if (!pause.hidden) {
    if (b === 'menu' || b === 'b') closePause();
    return;
  }
  if (ui.bagOpen()) {
    if (b === 'bag' || b === 'b' || b === 'menu') ui.setBag(false);
    return;
  }
  if (!$('finale').hidden) return;
  if (!$('viewer').hidden) {
    if (b === 'a' || b === 'b' || b === 'menu') ui.closeViewer();
    return;
  }
  if (!$('switches').hidden) {
    if (b === 'b' || b === 'menu') ui.closeSwitches();
    return;
  }
  if (ui.memoryOpen()) {
    if (b === 'a' || b === 'b') ui.memoryInput();
    return;
  }
  if (ui.termOpen()) return ui.termInput(b);
  if (ui.keypadOpen()) return ui.keypadInput(b);
  if (ui.radioOpen()) return ui.radioInput(b);
  if (ui.journalOpen()) {
    if (b === 'journal' || b === 'b' || b === 'a' || b === 'menu') ui.setJournal(false);
    return;
  }
  if (ui.dialogOpen()) {
    if (b === 'a' || b === 'b') ui.advanceDialog();
    return;
  }
  if (b === 'a') game.interact();
  else if (b === 'journal') game.openJournal();
  else if (b === 'bag') game.openBag();
  else if (b === 'menu') openPause();
});

setupInput();
ui.setupKeypadTouch();
ui.setupRadioTouch();
resize();
showTitle();
// l'écran de chargement (index.html) s'efface une fois la première image de l'accueil dessinée
const boot = (window as unknown as { __boot?: { step(p: number): void; done(): void } }).__boot;
boot?.step(0.85);
requestAnimationFrame(() => requestAnimationFrame(() => boot?.done()));

let last = performance.now();
function loop(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  try {
    if (title.hidden) game.update(dt);
    game.render();
  } catch (err) {
    console.error(err);
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Les outils (mode dev, mode capture) : seulement dans build:dev, voir src/profile/.
installTools({
  game: () => game,
  inGame: () => title.hidden === true,
  chapters: CHAPTERS,
  start: (c) => {
    setChapter(c);
    startNew();
  },
  resume: (c) => {
    setChapter(c);
    continueGame();
  },
  restart: (c) => {
    pause.hidden = true;
    setChapter(c);
    Game.clearSave();
    startNew();
  },
  bridge: () => {
    setChapter(vesper);
    bridgeToAzura();
  },
  resize,
});
