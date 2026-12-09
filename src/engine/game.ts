// Cœur du jeu : état du personnage, déplacements case par case, interactions, rendu.
import { heartbeat, playTheme, setHeatSound, sfx } from './audio.js';
import { heldDir, releaseAll } from './input.js';
import { ch } from './chapter.js';
import { writeLegacy } from './legacy.js';
import type { Api } from './content.js';
import { SOLID, charAt, type GameMap, type MapObject } from './world.js';
import { T, DECALS, person, bigTree, cutout, dish, dogSprite, iconCanvas, dogAsleep, type DogLook, frozenTrain, hash, hero, radioTower, shuttleWreck, solarTower, tile, type Dir } from './sprites.js';
import * as ui from './ui.js';
import { UI } from './lang/index.js';

/** Taille de la vue en pixels de jeu ; recalculée selon l'écran (voir main.ts). */
export const view = { w: 12 * T, h: 16 * T, padBottom: 0 }; // padBottom : zone cachée par les commandes
const HEAT_WARN = 17;
const HEAT_WAVE = 24;
const HEAT_FADE = 4;
let heatBuf: HTMLCanvasElement | null = null;
let heatGlow: HTMLCanvasElement | null = null, heatGlowW = 0, heatGlowH = 0;
const MOVE_TIME = 0.19; // secondes pour traverser une case

const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const DELTA: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

interface Save {
  map: string;
  x: number;
  y: number;
  dir: Dir;
  flags: string[];
  clues: string[];
  items: string[];
  fresh?: string[];
  counters?: Record<string, number>;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
}

interface Follower {
  x: number;
  y: number;
  dir: Dir;
  moving: { fx: number; fy: number } | null;
  /** Déplacement autonome de Pixel (venir s'asseoir, rapporter l'écrou) : suite de cases à parcourir. */
  walk?: { from: [number, number]; path: [number, number][]; t: number; speed: number } | null;
}

/** Ce que fait Pixel quand il ne se contente pas de suivre. */
type PixelMode = 'follow' | 'come' | 'sit' | 'pet' | 'rest' | 'fetch' | 'dig' | 'cut' | 'rescue' | 'stay';

/** Petits effets dessinés dans le monde : cœurs, « z », reflets de soleil, poussière, l'écrou lancé. */
interface Fx {
  kind: 'heart' | 'z' | 'spark' | 'dust' | 'smoke' | 'zap' | 'steam' | 'ember';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
}

export class Game {
  map: GameMap = ch().maps[ch().start.map];
  x = ch().start.x;
  y = ch().start.y;
  dir: Dir = ch().start.dir;
  moving: { fx: number; fy: number; t: number } | null = null;
  steps = 0;
  flags = new Set<string>();
  clues = new Set<string>();
  items = new Set<string>();
  fresh = new Set<string>();
  time = 0;
  blackout = false; // écran noir pendant l'introduction
  locked = false; // bloque le joueur (fondu…)
  particles: Particle[] = [];
  pixel: Follower | null = null;
  pixelMode: PixelMode = 'follow';
  /** Compteurs pour les succès (écrous lancés…). */
  counters: Record<string, number> = {};
  pixelTimer = 0;
  idle = 0;
  turnHold = 0;
  heroCrouch = 0;
  whineTimer = 3;
  homeBeep = 2;
  fx: Fx[] = [];
  /** L'écrou en vol ou posé au sol (coordonnées en pixels du monde). */
  nut: { fx: number; fy: number; tx: number; ty: number; t: number; dur: number; landed: boolean } | null = null;
  fetch: { stage: 'flying' | 'run' | 'pick' | 'back'; tx: number; ty: number } | null = null;
  fxTimer = 0;
  // ---- effets visuels ----
  /** Empreintes dans le sable, qui s'effacent peu à peu. */
  prints: { x: number; y: number; dir: Dir; life: number; drag?: boolean }[] = [];
  /** Objet ramassé ou indice trouvé : une petite animation au-dessus du héros. */
  pop: { kind: 'item' | 'clue'; id: string; t: number } | null = null;
  /** Scène où Pixel passe par un endroit où l'on ne peut pas aller. */
  cut: { kind: 'pixelFlap' | 'pixelVent' | 'pixelPower' | 'pixelCar'; obj: MapObject; stage: 'go' | 'act' | 'back'; t: number; snd: number; then?: () => void } | null = null;
  smokeTimer = 0;
  // ---- vagues de chaleur ----
  heatPhase: 'none' | 'warn' | 'wave' | 'fade' = 'none';
  heatT = 0;
  heatKind = '';
  heatStrength = 1;
  heatGauge = 0;
  outdoorTime = 0;
  outdoorSteps = 0;
  cycleTimer = 200;
  heatSaid = false;
  beatTimer = 0;
  heatSoundTimer = 0;
  steamTimer = 0;
  /** Sauvetage : Pixel traîne le héros évanoui jusqu'à l'abri le plus proche. */
  rescue: {
    stage: 'fall' | 'fetch' | 'drag' | 'out'; t: number; path: [number, number][]; i: number; max: number;
    door: MapObject | null; quick: boolean;
  } | null = null;
  drag: { fx: number; fy: number; t: number; dur: number } | null = null;
  heroAlpha = 1;
  /** Les habitants qu'on a abordés se tournent vers le héros. */
  npcFace = new Map<string, Dir>();
  /** Promenade des habitants : leur place d'origine, leur pas en cours, leur prochaine envie de bouger. */
  npcHome = new Map<string, [number, number]>();
  npcStep = new Map<string, { fx: number; fy: number; t: number }>();
  npcWait = new Map<string, number>();
  wake: { t: number; first: boolean; stood: number } | null = null;
  saveTimer = 0;
  bumpCooldown = 0;
  beepTimer = 0;
  openQ = new Set<string>();
  solvedQ = new Set<string>();
  ctx: CanvasRenderingContext2D;
  decalShuttle = shuttleWreck();
  decalDish = dish();
  decalTower = solarTower();
  decalRadio = radioTower();
  decalTrain = frozenTrain();
  decalBigTree = bigTree();

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
    for (let i = 0; i < 40; i++) this.particles.push(this.newParticle(true));
  }

  // ---------- sauvegarde ----------
  static hasSave(): boolean {
    try {
      return !!localStorage.getItem(ch().saveKey);
    } catch {
      return false;
    }
  }

  load(): boolean {
    try {
      const raw = localStorage.getItem(ch().saveKey);
      if (!raw) return false;
      const s = JSON.parse(raw) as Save;
      if (!ch().maps[s.map]) return false;
      this.map = ch().maps[s.map];
      this.x = s.x;
      this.y = s.y;
      this.dir = s.dir;
      this.flags = new Set(s.flags);
      this.clues = new Set(s.clues);
      this.items = new Set(s.items);
      this.fresh = new Set(s.fresh ?? []);
      this.counters = s.counters ?? {};
      if (this.flags.has('batteryFound')) this.flags.delete('sondeOn'); // anciennes sauvegardes
      this.refreshQuestions(true);
      if (this.fresh.size) document.getElementById('btn-journal')?.classList.add('fresh');
      if (this.flags.has('pixelOn')) this.placePixelBehind();
      return true;
    } catch {
      return false;
    }
  }

  /** Sauvegarde puis relit le stockage pour confirmer que tout est bien écrit. */
  saveVerified(): boolean {
    this.save();
    try {
      const raw = localStorage.getItem(ch().saveKey);
      if (!raw) return false;
      const s = JSON.parse(raw) as Save;
      return (
        s.map === this.map.id && s.x === this.x && s.y === this.y &&
        s.clues.length === this.clues.size && s.items.length === this.items.size && s.flags.length === this.flags.size
      );
    } catch {
      return false;
    }
  }

  save() {
    const s: Save = {
      map: this.map.id, x: this.x, y: this.y, dir: this.dir,
      flags: [...this.flags], clues: [...this.clues], items: [...this.items], fresh: [...this.fresh], counters: this.counters,
    };
    try {
      localStorage.setItem(ch().saveKey, JSON.stringify(s));
    } catch {
      /* stockage indisponible (navigation privée) : on continue sans sauvegarde */
    }
  }

  /** Ajoute 1 à un compteur de la partie (succès, héritage). */
  count(name: string) {
    this.counters[name] = (this.counters[name] ?? 0) + 1;
  }

  /** Fin du chapitre : on garde son héritage pour le suivant. */
  recordLegacy() {
    writeLegacy(ch().id, { at: new Date().toISOString(), counters: { ...this.counters }, data: ch().legacy?.(this) ?? {} });
  }

  static clearSave() {
    try {
      localStorage.removeItem(ch().saveKey);
    } catch {
      /* rien */
    }
  }

  // ---------- objets et règles de déplacement ----------
  /** Objet visible sur une case (les objets masqués par un drapeau sont ignorés). */
  objAt(x: number, y: number): MapObject | undefined {
    return this.map.objects.find(
      (o) =>
        o.x === x && o.y === y && !(o.hideWhen && this.flags.has(o.hideWhen)) && !(o.hiddenUntil && !this.flags.has(o.hiddenUntil)) &&
        !(o.showWhen && !this.flags.has(o.showWhen)),
    );
  }

  /** Comme objAt, mais trouve aussi les objets encore cachés (on peut les examiner sans les voir). */
  anyObjAt(x: number, y: number): MapObject | undefined {
    return this.objAt(x, y) ?? this.map.objects.find((o) => o.x === x && o.y === y && o.hiddenUntil && !this.flags.has(o.hiddenUntil));
  }

  blocked(x: number, y: number): boolean {
    // Pixel qui attend au pied de la capsule ne se laisse pas enjamber
    if (this.pixelMode === 'stay' && this.pixel && this.pixel.x === x && this.pixel.y === y) return true;
    const obj = this.objAt(x, y);
    if (obj) {
      if (obj.door) return !this.doorOpen(obj);
      if (obj.passWhen) return !this.flags.has(obj.passWhen);
      return true;
    }
    const hk = ch().hooks.blocked?.(this, x, y);
    if (hk !== undefined) return hk;
    return this.solidChar(x, y);
  }

  /** Case pleine (mur, eau…) ; l'eau toxique asséchée devient praticable. */
  solidChar(x: number, y: number): boolean {
    const c0 = charAt(this.map, x, y);
    if (c0 === '~' && this.map.dryFlag && this.flags.has(this.map.dryFlag)) return false;
    return (ch().solid ?? SOLID).has(c0);
  }

  doorOpen(obj: MapObject): boolean {
    return !!obj.door && (!obj.door.needs || this.flags.has(obj.door.needs));
  }

  get busy(): boolean {
    return (
      this.locked || this.blackout || ui.dialogOpen() || ui.journalOpen() || ui.keypadOpen() || ui.overlayOpen() || ui.bagOpen() ||
      ui.radioOpen()
    );
  }

  update(dt: number) {
    this.time += dt;
    this.updateParticles(dt);
    this.saveTimer += dt;
    this.bumpCooldown -= dt;
    if (this.saveTimer > 10) {
      this.saveTimer = 0;
      if (!this.blackout) this.save();
    }
    ch().hooks.update?.(this, dt);
    this.updateNpcs(dt);
    this.updatePixel(dt);
    this.updateHeat(dt);
    this.updateMovement(dt);
  }

  /**
   * Déplacement du héros, isolé ici pour pouvoir être remplacé par chapitre
   * (ch().features.movement). Pour l'instant, un seul système : case par case.
   */
  /** Les habitants qui se promènent, et ceux qui cessent de regarder le héros quand il s'éloigne. */
  updateNpcs(dt: number) {
    for (const [id, st] of this.npcStep) {
      st.t += dt / 0.4;
      if (st.t >= 1) this.npcStep.delete(id);
    }
    for (const o of this.map.objects) {
      if (!o.npc) continue;
      if (this.npcFace.has(o.id) && Math.abs(o.x - this.x) + Math.abs(o.y - this.y) > 1) this.npcFace.delete(o.id);
      const r = o.npc.wander;
      if (!r || this.busy || this.npcFace.has(o.id) || this.npcStep.has(o.id) || !this.objAt(o.x, o.y)) continue;
      // à côté du héros, on ne s'en va pas : il allait peut-être nous parler
      if (Math.abs(o.x - this.x) + Math.abs(o.y - this.y) <= 1) continue;
      if (!this.npcHome.has(o.id)) this.npcHome.set(o.id, [o.x, o.y]);
      const left = (this.npcWait.get(o.id) ?? 1 + Math.random() * 3) - dt;
      this.npcWait.set(o.id, left);
      if (left > 0) continue;
      this.npcWait.set(o.id, 1.5 + Math.random() * 3.5);
      const dirs: Dir[] = ['up', 'down', 'left', 'right'];
      const d = dirs[Math.floor(Math.random() * 4)];
      const [dx, dy] = DELTA[d];
      const [hx0, hy0] = this.npcHome.get(o.id)!;
      const tx = o.x + dx, ty = o.y + dy;
      o.npc.dir = d;
      if (Math.abs(tx - hx0) > r || Math.abs(ty - hy0) > r) continue;
      if (tx === this.x && ty === this.y) continue;
      if (this.moving && this.x === tx && this.y === ty) continue;
      if (this.pixel && this.pixel.x === tx && this.pixel.y === ty) continue;
      if (this.objAt(tx, ty) || this.solidChar(tx, ty)) continue;
      this.npcStep.set(o.id, { fx: o.x, fy: o.y, t: 0 });
      o.x = tx;
      o.y = ty;
    }
  }

  updateMovement(dt: number) {
    if (this.moving) {
      this.moving.t += dt / MOVE_TIME;
      if (this.moving.t < 1) return;
      this.moving = null;
      if (this.pixel) this.pixel.moving = null;
    }
    if (this.busy) return;
    if (this.turnHold > 0) {
      this.turnHold -= dt;
      return;
    }
    const d = heldDir();
    if (!d) {
      this.idle += dt;
      return;
    }
    const [dx, dy] = DELTA[d];
    const nx = this.x + dx;
    const ny = this.y + dy;
    // Pixel juste là (derrière ou à côté) : on se tourne d'abord vers lui, sans bouger,
    // pour pouvoir le caresser avec A. Garder la flèche appuyée fait ensuite avancer.
    const p0 = this.pixel;
    if (p0 && !p0.walk && p0.x === nx && p0.y === ny && this.dir !== d && this.pixelMode !== 'fetch' && this.pixelMode !== 'cut') {
      this.dir = d;
      this.turnHold = 0.28;
      if (this.pixelMode === 'follow') this.facePixelToHero();
      return;
    }
    this.dir = d;
    this.idle = 0;
    if (this.pixelMode !== 'follow' && this.pixelMode !== 'fetch' && this.pixelMode !== 'stay') {
      this.pixelMode = 'follow';
      if (this.pixel) this.pixel.walk = null;
    }
    const obj = this.objAt(nx, ny);
    if (obj?.door && this.doorOpen(obj)) {
      sfx.door();
      this.warp(obj.door.to, obj.door.x, obj.door.y, obj.door.dir);
      return;
    }
    if (this.blocked(nx, ny)) {
      if (this.bumpCooldown <= 0) {
        sfx.bump();
        this.bumpCooldown = 0.35;
      }
      return;
    }
    if (this.pixel && this.pixelMode !== 'stay') {
      // Pixel prend la place que le joueur vient de quitter
      const p = this.pixel;
      if (p.x !== this.x || p.y !== this.y) {
        p.dir = this.x > p.x ? 'right' : this.x < p.x ? 'left' : this.y > p.y ? 'down' : 'up';
      }
      p.moving = { fx: p.x, fy: p.y };
      p.walk = null;
      p.x = this.x;
      p.y = this.y;
    }
    this.moving = { fx: this.x, fy: this.y, t: 0 };
    if (this.map.outdoor) this.outdoorSteps += 1;
    if (this.map.outdoor) {
      const ground = charAt(this.map, this.x, this.y);
      if (ground === 'S' || ground === '.') {
        for (let i = 0; i < 2; i++)
          this.fx.push({ kind: 'dust', x: this.x * T + 5 + Math.random() * 6, y: this.y * T + 14, vx: (Math.random() - 0.5) * 16, vy: -10 - Math.random() * 8, life: 0.35, max: 0.35 });
        if (ground === 'S') this.prints.push({ x: this.x, y: this.y, dir: this.dir, life: 9 });
        if (this.prints.length > 40) this.prints.shift();
      }
    }
    this.x = nx;
    this.y = ny;
    this.steps += 1;
    sfx.step();
  }

  warp(mapId: string, x: number, y: number, dir: Dir) {
    this.locked = true;
    releaseAll();
    ui.fade(() => {
      this.map = ch().maps[mapId];
      this.x = x;
      this.y = y;
      this.dir = dir;
      this.moving = null;
      this.locked = false;
      this.pixelMode = 'follow';
      this.nut = null;
      this.npcFace.clear();
      this.idle = 0;
      this.outdoorTime = 0;
      if (this.flags.has('pixelOn')) this.placePixelBehind();
      ui.showPlace(this.map.name);
      this.startMusic();
      this.save();
      ch().hooks.onEnterMap?.(this, mapId);
    });
  }

  placePixelBehind() {
    const [dx, dy] = DELTA[this.dir];
    let px = this.x - dx;
    let py = this.y - dy;
    if (this.blocked(px, py)) {
      px = this.x;
      py = this.y;
    }
    this.pixel = { x: px, y: py, dir: this.dir, moving: null };
  }

  facing(): [number, number] {
    const [dx, dy] = DELTA[this.dir];
    return [this.x + dx, this.y + dy];
  }

  interact() {
    if (this.busy || this.moving) return;
    const [fx, fy] = this.facing();
    const obj = this.anyObjAt(fx, fy);
    if (ch().hooks.beforeInteract?.(this, obj, fx, fy)) return;
    if (this.pixel && this.pixel.x === fx && this.pixel.y === fy && !this.pixel.walk && !obj) return this.petPixel();
    if (obj?.npc) this.npcFace.set(obj.id, OPPOSITE[this.dir]);
    if (obj?.script) {
      ch().scripts[obj.script]?.(this.api);
      return;
    }
    if (this.pixel && this.pixel.x === fx && this.pixel.y === fy && !this.pixel.walk) return this.petPixel();
    ch().hooks.describeTile?.(this, charAt(this.map, fx, fy), fx, fy);
  }

  // ---------- Pixel ----------
  /** Une case où Pixel peut marcher (ni mur, ni objet, ni le héros sauf permission). */
  pixelFree(x: number, y: number, allowHero = false) {
    if (x < 0 || y < 0 || x >= this.map.width || y >= this.map.height) return false;
    if (!allowHero && x === this.x && y === this.y) return false;
    if (this.objAt(x, y)) return false;
    const hk = ch().hooks.blocked?.(this, x, y);
    if (hk !== undefined) return !hk;
    return !this.solidChar(x, y);
  }

  /** Plus court chemin (quelques cases au plus) pour Pixel. */
  pixelPath(from: [number, number], to: [number, number], allowHero = false, max = 8): [number, number][] | null {
    const key = (x: number, y: number) => `${x},${y}`;
    const prev = new Map<string, string | null>([[key(...from), null]]);
    const queue: [number, number, number][] = [[from[0], from[1], 0]];
    while (queue.length) {
      const [x, y, d] = queue.shift()!;
      if (x === to[0] && y === to[1]) {
        const path: [number, number][] = [];
        let k: string | null = key(x, y);
        while (k && k !== key(...from)) {
          const [a, b] = k.split(',').map(Number);
          path.unshift([a, b]);
          k = prev.get(k) ?? null;
        }
        return path;
      }
      if (d >= max) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (prev.has(key(nx, ny)) || !this.pixelFree(nx, ny, allowHero)) continue;
        prev.set(key(nx, ny), key(x, y));
        queue.push([nx, ny, d + 1]);
      }
    }
    return null;
  }

  walkPixel(path: [number, number][], tilesPerSec: number) {
    const p = this.pixel!;
    p.moving = null;
    p.walk = path.length ? { from: [p.x, p.y], path, t: 0, speed: tilesPerSec } : null;
    if (!path.length) this.onPixelArrived();
  }

  facePixelToHero() {
    const p = this.pixel!;
    if (this.x !== p.x) p.dir = this.x > p.x ? 'right' : 'left';
  }

  /** Quand on s'arrête un moment, Pixel vient s'asseoir devant nous. */
  pixelCome() {
    const p = this.pixel!;
    const [dx, dy] = DELTA[this.dir];
    const spots: [number, number][] = [[this.x + dx, this.y + dy], [this.x + dy, this.y + dx], [this.x - dy, this.y - dx]];
    for (const spot of spots) {
      if (spot[0] === p.x && spot[1] === p.y) {
        this.pixelMode = 'sit';
        this.facePixelToHero();
        return;
      }
      if (!this.pixelFree(spot[0], spot[1])) continue;
      const path = this.pixelPath([p.x, p.y], spot, false, 5);
      if (!path) continue;
      this.pixelMode = 'come';
      this.walkPixel(path, 3.6);
      return;
    }
    this.pixelMode = 'sit'; // pas de place : il s'assoit là où il est
    this.facePixelToHero();
  }

  onPixelArrived() {
    if (this.pixelMode === 'stay') {
      this.facePixelToHero();
      return;
    }
    if (this.pixelMode === 'come') {
      this.pixelMode = 'sit';
      this.facePixelToHero();
      return;
    }
    if (this.pixelMode !== 'fetch' || !this.fetch) return;
    if (this.fetch.stage === 'run') {
      this.fetch.stage = 'pick';
      this.pixelTimer = 0.35;
      this.nut = null;
      sfx.key();
    } else if (this.fetch.stage === 'back') {
      this.fetch = null;
      this.items.add('ecrou');
      this.counters.nut = (this.counters.nut ?? 0) + 1;
      this.unlockCheck();
      this.locked = false;
      this.facePixelToHero();
      this.pixelMode = 'pet';
      this.pixelTimer = 1.4;
      this.idle = 3;
      sfx.pixelHappy();
      ui.toast(UI().toast.nutBack);
    }
  }

  // ---------- les souvenirs de Pixel ----------
  /** Temps restant de la projection en jeu (le cône de lumière depuis l'œil de Pixel). */
  projecting = 0;

  plugMemory(n: number, onDone?: () => void) {
    const p = this.pixel;
    if (!p) return ui.say(['Une carte mémoire abîmée. Le connecteur a une forme étrange…', 'On dirait une prise faite pour un robot.']);
    if (this.map.dark) return ui.say(['Pixel recule, les oreilles plaquées, et gémit.', 'Il a peur du noir : il refuse d’ouvrir sa trappe ici. Il faudra lire la carte à la lumière.']);
    if (this.map.outdoor && (this.heatPhase === 'warn' || this.heatPhase === 'wave')) return ui.say(['Pas maintenant : la chaleur affole Pixel.']);
    this.locked = true;
    releaseAll();
    p.walk = null;
    this.pixelMode = 'sit';
    this.facePixelToHero();
    this.heroCrouch = 1.2;
    sfx.door();
    // la petite trappe s'ouvre, l'œil s'éteint, puis projette
    window.setTimeout(() => {
      sfx.projector();
      this.projecting = 1.3;
    }, 600);
    window.setTimeout(() => {
      playTheme('home');
      ui.openMemory(n, () => {
        this.items.delete(`memo${n}`);
        this.flags.add(`memo${n}Seen`);
        this.locked = false;
        this.projecting = 0;
        this.startMusic();
        this.addClue(`memo${n}`);
        // Pixel secoue la tête, comme au sortir d'un rêve
        this.pixelMode = 'pet';
        this.pixelTimer = 1.2;
        this.save();
        onDone?.();
      });
    }, 1900);
  }

  /** Lit, l'une après l'autre, toutes les cartes mémoire du sac (dans l'ordre). */
  plugAllMemories(onDone?: () => void) {
    const held = () => ch().memories.map((_, i) => i + 1).filter((n) => this.items.has(`memo${n}`));
    const next = held()[0];
    if (next === undefined || !this.pixel) return onDone?.();
    this.plugMemory(next, () => {
      if (!held().length) return onDone?.();
      window.setTimeout(() => ui.say(['Pixel cligne des yeux… sa trappe se rouvre. Une autre carte.'], () => this.plugAllMemories(onDone)), 1300);
    });
  }

  /** Revoir un souvenir depuis le journal (Pixel n'a pas besoin d'être là). */
  replayMemory(n: number) {
    playTheme('home');
    ui.openMemory(n, () => this.startMusic());
  }

  /** Succès : on vérifie ceux qui viennent d'être atteints. */
  unlockCheck() {
    for (const a of ch().achievements) {
      if (this.flags.has(`ach_${a.id}`)) continue;
      if ((this.counters[a.counter] ?? 0) >= a.goal) {
        this.flags.add(`ach_${a.id}`);
        ui.achievement(a.title, a.text);
        this.save();
      }
    }
  }

  petPixel() {
    this.count('pet');
    if (!this.pixel || this.pixelMode === 'fetch') return;
    this.pixelMode = 'pet';
    this.pixelTimer = 1.8;
    this.heroCrouch = 1.5;
    this.idle = Math.max(this.idle, 3);
    this.facePixelToHero();
    this.flags.add('petPixel');
    sfx.pixelHappy();
    const hx = this.pixel.x * T + 8;
    const hy = this.pixel.y * T + 2;
    for (let i = 0; i < 3; i++) this.fx.push({ kind: 'heart', x: hx - 3 + i * 3, y: hy, vx: (i - 1) * 3, vy: -14, life: 1.3 + i * 0.35, max: 1.3 + i * 0.35 });
  }

  throwNut() {
    const p = this.pixel;
    if (!p) return ui.say(['Tu fais sauter l’écrou dans ta main. Personne pour courir après…']);
    if (this.map.dark) return ui.say(['Pixel se colle à tes jambes. Pas question de courir dans le noir.']);
    const [dx, dy] = DELTA[this.dir];
    let n = 0;
    for (let i = 1; i <= 4; i++) {
      if (!this.pixelFree(this.x + dx * i, this.y + dy * i)) break;
      n = i;
    }
    if (n < 2) return ui.say(['Pas assez de place pour lancer l’écrou par ici.']);
    const tx = this.x + dx * n, ty = this.y + dy * n;
    this.items.delete('ecrou');
    this.locked = true;
    releaseAll();
    p.walk = null;
    this.nut = { fx: this.x * T + 8, fy: this.y * T + 4, tx: tx * T + 8, ty: ty * T + 11, t: 0, dur: 0.14 * n + 0.2, landed: false };
    this.fetch = { stage: 'flying', tx, ty };
    this.pixelMode = 'fetch';
    sfx.throwNut();
  }

  /** Pixel est chez lui : près de la maison de Betti, ou dedans. */
  atPixelHome() {
    return !!this.pixel && !!ch().hooks.isPixelHome?.(this);
  }

  updatePixel(dt: number) {
    for (const f of this.fx) {
      f.life -= dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.kind === 'dust') f.vy += 40 * dt;
    }
    this.fx = this.fx.filter((f) => f.life > 0);
    this.heroCrouch -= dt;
    if (this.projecting > 0) this.projecting -= dt;
    ch().hooks.updateLate?.(this, dt);
    for (const pr of this.prints) pr.life -= dt;
    this.prints = this.prints.filter((pr) => pr.life > 0);
    if (this.pop) {
      this.pop.t += dt;
      if (this.pop.t > 1.4) this.pop = null;
    }
    // fumée de l'épave de navette
    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0) {
      this.smokeTimer = 0.35;
      for (const d of this.map.decals ?? []) {
        if (d.kind !== 'shuttle') continue;
        const x = (d.x + d.w * 0.55) * T + (Math.random() - 0.5) * 8;
        const y = (d.y + d.h * 0.35) * T;
        this.fx.push({ kind: 'smoke', x, y, vx: 4 + Math.random() * 4, vy: -6 - Math.random() * 4, life: 3.2, max: 3.2 });
      }
    }
    this.updateCut(dt);
    const p = this.pixel;
    if (!p) return;
    this.pixelTimer -= dt;
    this.fxTimer -= dt;

    // marche autonome
    if (p.walk) {
      const w = p.walk;
      w.t += dt * w.speed;
      const next = w.path[0];
      if (next && next[0] !== w.from[0]) p.dir = next[0] > w.from[0] ? 'right' : 'left';
      while (w.t >= 1 && w.path.length) {
        w.from = w.path.shift()!;
        p.x = w.from[0];
        p.y = w.from[1];
        w.t -= 1;
      }
      if (!w.path.length) {
        p.walk = null;
        this.onPixelArrived();
      }
    }

    // l'écrou lancé
    if (this.nut && !this.nut.landed) {
      this.nut.t += dt / this.nut.dur;
      if (this.nut.t >= 1) {
        this.nut.landed = true;
        for (let i = 0; i < 4; i++) this.fx.push({ kind: 'dust', x: this.nut.tx, y: this.nut.ty, vx: (Math.random() - 0.5) * 30, vy: -20, life: 0.4, max: 0.4 });
        if (this.fetch) {
          this.fetch.stage = 'run';
          const path = this.pixelPath([p.x, p.y], [this.fetch.tx, this.fetch.ty], true, 10) ?? [[this.fetch.tx, this.fetch.ty]];
          this.walkPixel(path, 7);
        }
      }
    }
    if (this.fetch?.stage === 'pick' && this.pixelTimer <= 0) {
      this.fetch.stage = 'back';
      const [dx, dy] = DELTA[this.dir];
      const back: [number, number] = [this.x + dx, this.y + dy];
      this.walkPixel(this.pixelPath([p.x, p.y], back, false, 10) ?? [back], 5);
    }

    // humeurs
    if (this.pixelMode === 'pet' && this.pixelTimer <= 0) this.pixelMode = 'sit';
    if (this.pixelMode === 'dig' && this.pixelTimer <= 0) this.pixelMode = this.idle > 2.5 ? 'sit' : 'follow';
    if (this.pixelMode === 'follow' && !p.walk && !this.moving && !this.busy && this.idle > 2.5) this.pixelCome();
    if (this.pixelMode === 'sit' && !this.map.dark && this.idle > 9 && this.heatPhase === 'none') this.pixelMode = 'rest';
    if (this.pixelMode === 'rest' && this.heatPhase !== 'none' && this.map.outdoor) this.pixelMode = 'sit';

    // petits effets
    if (this.pixelMode === 'dig' && this.fxTimer <= 0) {
      this.fxTimer = 0.12;
      const fxX = p.x * T + (p.dir === 'left' ? 2 : 14);
      this.fx.push({ kind: 'dust', x: fxX, y: p.y * T + 13, vx: (p.dir === 'left' ? 1 : -1) * (10 + Math.random() * 25), vy: -25 - Math.random() * 15, life: 0.45, max: 0.45 });
    }
    if (this.pixelMode === 'rest' && this.fxTimer <= 0) {
      if (this.map.outdoor) {
        this.fxTimer = 0.45;
        this.fx.push({ kind: 'spark', x: p.x * T + 5 + Math.random() * 6, y: p.y * T + 9, vx: 0, vy: -9, life: 0.9, max: 0.9 });
      } else {
        this.fxTimer = 1.5;
        this.fx.push({ kind: 'z', x: p.x * T + (p.dir === 'left' ? 2 : 13), y: p.y * T + 6, vx: p.dir === 'left' ? -3 : 3, vy: -7, life: 1.6, max: 1.6 });
      }
    }
    // dans le noir, il gémit de temps en temps ; chez lui, il jappe de joie
    if (this.map.dark) {
      this.whineTimer -= dt;
      if (this.whineTimer <= 0) {
        this.whineTimer = 6 + Math.random() * 5;
        sfx.pixelWhine();
      }
    } else if (this.atPixelHome()) {
      this.homeBeep -= dt;
      if (this.homeBeep <= 0) {
        this.homeBeep = 5 + Math.random() * 4;
        sfx.pixelHappy();
      }
    }
  }

  pixelLook(): DogLook {
    const p = this.pixel!;
    const t = this.time;
    const dark = !!this.map.dark;
    const happy = this.atPixelHome();
    const wag = happy ? Math.floor(t * 11) % 2 : Math.floor(t * 2.2) % 2 ? 1 : 2;
    const eye = t % 3.7 < 0.12 ? 'closed' : dark ? 'wide' : 'on';
    if (this.rescue) {
      const flick = Math.floor(t * 7) % 3 === 0 ? 'closed' : 'wide';
      if (this.rescue.stage === 'drag') return { pose: 'stand', frame: Math.floor(t * (this.rescue.quick ? 14 : 6)) % 4, eye: flick, tail: 3, earsDown: true };
      if (p.walk) return { pose: 'stand', frame: Math.floor(t * 16) % 4, eye: 'wide', tail: 3, earsDown: true };
      return { pose: 'sit', eye: 'wide', tail: 3, earsDown: true };
    }
    if (this.wake) {
      // épuisé, couché ; son œil vacille, puis se rallume
      const recovering = this.wake.stood > 0 && this.wake.t > this.wake.stood + 1.2;
      return { pose: 'lie', eye: recovering ? (t % 2 < 0.15 ? 'closed' : 'on') : Math.floor(t * 3) % 4 === 0 ? 'on' : 'closed', tail: 2 };
    }
    if (this.map.outdoor && (this.heatPhase === 'warn' || this.heatPhase === 'wave')) {
      // la chaleur l'affole : oreilles basses, queue rentrée, l'œil écarquillé
      if (p.walk || (this.moving && p.moving)) return { pose: 'stand', frame: Math.floor(t * 10) % 4, eye: 'wide', tail: 3, earsDown: true };
      if (this.pixelMode === 'pet') return { pose: 'sit', eye: 'happy', tail: 2, earsDown: true };
      return { pose: this.pixelMode === 'sit' || this.pixelMode === 'come' ? 'sit' : 'stand', eye: t % 1.6 < 0.1 ? 'closed' : 'wide', tail: 3, earsDown: true };
    }
    if (this.cut?.stage === 'act' && this.cut.kind === 'pixelPower') {
      return { pose: 'sit', eye: this.cut.t > 1.6 ? 'closed' : 'wide', tail: 2, earsDown: true };
    }
    if (p.walk) {
      const run = this.pixelMode === 'fetch';
      return { pose: dark ? 'scared' : 'stand', frame: Math.floor(t * (run ? 16 : 10)) % 4, tail: dark ? 3 : Math.floor(t * 9) % 2, earsDown: dark || run };
    }
    if (this.pixelMode === 'dig' || this.fetch?.stage === 'pick') return { pose: 'dig', frame: Math.floor(t * 9) % 2, tail: Math.floor(t * 7) % 2 };
    if (this.pixelMode === 'pet') return { pose: 'sit', eye: 'happy', tail: Math.floor(t * 13) % 2 };
    if (this.pixelMode === 'rest') {
      return this.map.outdoor
        ? { pose: 'sun', frame: Math.floor(t * 2.5) % 4, eye: 'closed', tail: t % 5 < 0.5 ? 1 : 2 }
        : { pose: 'lie', eye: 'closed', tail: 2 };
    }
    if (dark) return { pose: 'scared', eye, tail: 3 };
    if (this.pixelMode === 'stay') return { pose: 'sit', eye, tail: Math.floor(t * 1.2) % 2 ? 1 : 2 };
    if (this.pixelMode === 'sit' || this.pixelMode === 'come') return { pose: 'sit', eye, tail: wag };
    // il suit : il trottine quand on marche
    const moving = this.moving && p.moving;
    const frame = moving ? (this.moving!.t < 0.5 ? (this.steps % 2 ? 1 : 3) : 0) : 0;
    return { pose: 'stand', frame, eye, tail: moving ? Math.floor(t * 8) % 2 : wag };
  }

  /** La vague à l'écran : ciel qui rougit, éblouissement, air qui ondule, thermomètre, éclair blanc. */
  renderHeat() {
    const c = this.ctx;
    const outside = this.map.outdoor && !this.map.dark;
    const k = this.heatK();
    if (k > 0 && outside) {
      // l'air qui ondule : une seule copie de l'image, puis de larges bandes décalées d'un pixel au plus,
      // lentement — l'ancienne version copiait l'écran sur lui-même 90 fois par image (lent sur iPhone, et ça sautillait)
      const amp = k * 1.25;
      if (amp >= 0.5) {
        const cv = c.canvas;
        if (!heatBuf || heatBuf.width !== cv.width || heatBuf.height !== cv.height) {
          heatBuf = document.createElement('canvas');
          heatBuf.width = cv.width;
          heatBuf.height = cv.height;
        }
        const b = heatBuf.getContext('2d')!;
        b.drawImage(cv, 0, 0);
        const sy = cv.height / view.h;
        const band = 4;
        for (let y = 0; y < view.h; y += band) {
          const off = Math.round(Math.sin(y * 0.045 + this.time * 2.4) * amp);
          if (off) c.drawImage(heatBuf, 0, y * sy, cv.width, band * sy, off, y, view.w, band);
        }
      }
      c.fillStyle = `rgba(255,70,20,${0.22 * k})`;
      c.fillRect(0, 0, view.w, view.h);
      if (!heatGlow || heatGlowW !== view.w || heatGlowH !== view.h) {
        heatGlowW = view.w;
        heatGlowH = view.h;
        heatGlow = document.createElement('canvas');
        heatGlow.width = view.w;
        heatGlow.height = view.h;
        const gc = heatGlow.getContext('2d')!;
        const g = gc.createRadialGradient(view.w * 0.85, 0, 0, view.w * 0.85, 0, view.h * 0.9);
        g.addColorStop(0, 'rgba(255,245,210,0.5)');
        g.addColorStop(1, 'rgba(255,245,210,0)');
        gc.fillStyle = g;
        gc.fillRect(0, 0, view.w, view.h);
      }
      c.globalAlpha = k;
      c.drawImage(heatGlow, 0, 0);
      c.globalAlpha = 1;
      if (this.heatPhase === 'wave') {
        const pulse = 0.06 + 0.04 * Math.sin(this.time * 2.5);
        c.fillStyle = `rgba(255,220,160,${pulse})`;
        c.fillRect(0, 0, view.w, view.h);
      }
    } else if (k > 0) {
      c.fillStyle = `rgba(255,90,30,${0.07 * k})`; // dedans, une lueur chaude passe sous les portes
      c.fillRect(0, 0, view.w, view.h);
    }
    // l'éclair blanc quand le héros s'effondre
    if (this.rescue?.stage === 'fall') {
      const a = Math.max(0, 1 - this.rescue.t / (this.rescue.quick ? 0.5 : 1.2));
      c.fillStyle = `rgba(255,250,235,${a})`;
      c.fillRect(0, 0, view.w, view.h);
    }
    // thermomètre de chaleur
    if ((this.heatPhase !== 'none' && outside) || this.heatGauge > 0.01) {
      const x = view.w - 12, y = 8, h = 30;
      const danger = this.heatGauge > 0.7 && Math.floor(this.time * 6) % 2 === 0;
      c.fillStyle = '#14101c';
      c.fillRect(x - 1, y - 1, 7, h + 2);
      c.fillRect(x - 3, y + h - 1, 11, 9);
      c.fillStyle = '#efe6d2';
      c.fillRect(x, y, 5, h);
      c.fillRect(x - 2, y + h, 9, 7);
      const fillH = Math.round(h * Math.min(1, this.heatGauge));
      c.fillStyle = danger ? '#ffef9a' : '#e8442c';
      c.fillRect(x + 1, y + h - fillH, 3, fillH);
      c.fillRect(x - 1, y + h + 1, 7, 5);
      c.fillStyle = 'rgba(255,255,255,0.6)';
      c.fillRect(x + 1, y + 1, 1, h - 2);
      if (this.items.has('combinaison')) {
        c.fillStyle = '#c9ced6';
        c.fillRect(x - 6, y + 2, 3, 3);
      }
    }
  }

  /** Une case qui fait de l'ombre : mur, décor plein, objet qui bloque (pas les portes). */
  castsShadow(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.map.width || y >= this.map.height) return false;
    const obj = this.objAt(x, y);
    if (obj) return !obj.door && !obj.passWhen;
    if (charAt(this.map, x, y) === '~') return false; // l'eau ne fait pas d'ombre
    return this.solidChar(x, y);
  }

  /**
   * Ombres portées, lumière venant d'en haut à gauche :
   * - au pied des murs et des bâtiments, une bande d'ombre douce ;
   * - les autres objets (arbres, voitures, caisses, panneaux…) projettent une ombre à leur forme.
   */
  renderShadows(vis: [string, number, number][], ox: number, oy: number) {
    const c = this.ctx;
    const names = new Map<string, string>();
    for (const [n, x, y] of vis) names.set(`${x},${y}`, n);
    const isWall = (n: string | undefined) => !!n && /(Top|Front)$/.test(n);
    const shaped: [string, number, number][] = [];
    for (const [name, x, y] of vis) {
      const sx = x * T - ox, sy = y * T - oy;
      if (this.castsShadow(x, y)) {
        if (!isWall(name)) shaped.push([name, x, y]);
        continue;
      }
      if (isWall(names.get(`${x},${y - 1}`))) {
        const a = [0.26, 0.18, 0.11, 0.05];
        for (let i = 0; i < a.length; i++) {
          c.fillStyle = `rgba(10,6,20,${a[i]})`;
          c.fillRect(sx, sy + i, T, 1);
        }
      }
      if (isWall(names.get(`${x - 1},${y}`))) {
        c.fillStyle = 'rgba(10,6,20,0.12)';
        c.fillRect(sx, sy, 2, T);
      }
    }
    // ombre à la forme de l'objet, puis l'objet redessiné par-dessus son ombre
    for (const [name, x, y] of shaped) {
      const co = cutout(name, hash(x, y));
      if (!co) continue;
      const obj = this.objAt(x, y);
      const sh = obj ? this.shakeOf(obj) : 0;
      const sx = x * T - ox + sh, sy = y * T - oy;
      c.globalAlpha = 0.26;
      c.drawImage(co.shadow, sx + 2, sy + 2);
      c.globalAlpha = 1;
      c.drawImage(co.img, sx, sy);
    }
  }

  renderPrints(ox: number, oy: number) {
    const c = this.ctx;
    for (const pr of this.prints) {
      c.fillStyle = `rgba(90,50,20,${Math.min(0.35, pr.life / 9 * 0.35)})`;
      const sx = pr.x * T - ox, sy = pr.y * T - oy;
      if (pr.drag) {
        c.fillStyle = `rgba(80,45,20,${Math.min(0.4, (pr.life / 12) * 0.4)})`;
        c.fillRect(sx + 3, sy + 7, 10, 3);
        continue;
      }
      if (pr.dir === 'left' || pr.dir === 'right') {
        c.fillRect(sx + 4, sy + 9, 2, 1);
        c.fillRect(sx + 9, sy + 12, 2, 1);
      } else {
        c.fillRect(sx + 5, sy + 6, 1, 2);
        c.fillRect(sx + 9, sy + 10, 1, 2);
      }
    }
  }

  /** Le décor qui vit : écrans, capsules, cuves, turbines, robot, emblèmes. */
  renderAmbient(vis: [string, number, number][], ox: number, oy: number) {
    const c = this.ctx;
    const t = this.time;
    for (const [name, x, y] of vis) {
      const sx = x * T - ox, sy = y * T - oy;
      const ph = (x * 7 + y * 13) % 10; // chaque objet a son propre rythme
      ch().hooks.renderTile?.(this, c, name, x, y, sx, sy);
      if (name === 'terminal') {
        // une ligne de balayage et un curseur qui clignote
        c.fillStyle = 'rgba(120,255,190,0.18)';
        c.fillRect(sx + 4, sy + 6 + Math.floor((t * 6 + ph) % 5), 8, 1);
        if (Math.floor(t * 2 + ph) % 2) { c.fillStyle = '#9dffcf'; c.fillRect(sx + 9, sy + 9, 2, 1); }
      } else if (name === 'archiveTerm') {
        if (Math.floor(t * 2 + ph) % 2) { c.fillStyle = '#7dff9d'; c.fillRect(sx + 10, sy + 6, 1, 1); }
        c.fillStyle = 'rgba(70,224,138,0.12)';
        c.fillRect(sx + 4, sy + 3 + Math.floor((t * 5 + ph) % 5), 8, 1);
      } else if (name === 'capsule' || name === 'capsuleEmpty' || name === 'cultureTankEmpty') {
        // un reflet qui glisse sur la vitre de temps en temps
        const k = ((t + ph * 0.7) % 6) / 0.9;
        if (k < 1) {
          const gx = sx + 4 + Math.floor(k * 9);
          c.fillStyle = 'rgba(220,250,255,0.45)';
          c.fillRect(gx, sy + 3, 1, 9);
          c.fillStyle = 'rgba(220,250,255,0.2)';
          c.fillRect(gx + 1, sy + 3, 1, 9);
        }
      } else if (name === 'capsuleFrost') {
        if (Math.floor(t * 3 + ph) % 7 === 0) { c.fillStyle = '#ffffff'; c.fillRect(sx + 5 + (ph % 6), sy + 4 + (ph % 7), 1, 1); }
      } else if (name === 'cultureTank') {
        // des bulles qui montent dans le liquide
        for (let i = 0; i < 3; i++) {
          const k = (t * 0.6 + i * 0.33 + ph * 0.1) % 1;
          c.fillStyle = 'rgba(255,240,200,0.55)';
          c.fillRect(sx + 5 + ((i * 3 + ph) % 6), sy + 11 - Math.floor(k * 8), 1, 1);
        }
      } else if (name === 'turbine' && this.flags.has('heliosOn')) {
        // les pales tournent
        const f = Math.floor(t * 10) % 2;
        c.fillStyle = '#3a3f48';
        c.fillRect(sx + 4, sy + 6, 8, 6);
        c.fillStyle = '#8a93a2';
        if (f) { c.fillRect(sx + 7, sy + 6, 2, 6); c.fillRect(sx + 4, sy + 8, 8, 2); }
        else { for (let i = 0; i < 6; i++) { c.fillRect(sx + 4 + i + 1, sy + 6 + i, 1, 1); c.fillRect(sx + 10 - i, sy + 6 + i, 1, 1); } }
        c.fillStyle = '#5ef0ff';
        c.fillRect(sx + 12, sy + 4, 1, 1);
      } else if (name === 'robot') {
        if (Math.floor(t * 1.3 + ph) % 3 === 0) { c.fillStyle = '#4a1010'; c.fillRect(sx + 11, sy + 6, 2, 1); }
      } else if (name.endsWith('Emblem')) {
        c.fillStyle = `rgba(94,240,255,${0.06 + 0.06 * Math.sin(t * 2 + ph)})`;
        c.fillRect(sx + 2, sy + 1, 12, 11);
      } else if (name === 'toxic0' || name === 'toxic1') {
        // reflets qui scintillent sur l'eau
        if (Math.floor(t * 4 + ph) % 5 === 0) { c.fillStyle = 'rgba(220,255,200,0.6)'; c.fillRect(sx + 3 + (ph % 9), sy + 4 + (ph % 7), 2, 1); }
      }
    }
  }

  /** Les grands décors s'animent : balise de la tour radio, reflet des tours solaires. */
  animateDecal(kind: string, left: number, top: number, w: number, _h: number) {
    const c = this.ctx;
    const t = this.time;
    if (kind === 'radioTower') {
      if (Math.floor(t * 1.2) % 2) {
        c.fillStyle = 'rgba(255,60,60,0.3)';
        c.fillRect(left + w / 2 - 3, top - 1, 6, 5);
        c.fillStyle = '#ff4040';
        c.fillRect(left + w / 2 - 1, top + 1, 2, 2);
      }
    } else if (kind === 'tower') {
      const a = 0.25 + 0.25 * Math.sin(t * 1.5);
      c.fillStyle = `rgba(255,236,160,${a})`;
      c.fillRect(left + w / 2 - 2, top + 1, 4, 3);
    } else if (kind === 'dish') {
      if (Math.floor(t * 0.8) % 2) { c.fillStyle = '#ffcf4a'; c.fillRect(left + w / 2, top + 2, 1, 1); }
    }
  }

  /** Les arcs électriques entre Pixel et le boîtier de la porte. */
  renderZap(ox: number, oy: number) {
    const cut = this.cut;
    if (!cut || cut.stage !== 'act' || cut.kind !== 'pixelPower' || !this.pixel) return;
    const c = this.ctx;
    const [px, py] = this.pixelPixel();
    const ax = px - ox + 8, ay = py - oy + 6;
    const bx = cut.obj.x * T - ox + 8, by = cut.obj.y * T - oy + 8;
    for (let arc = 0; arc < 2; arc++) {
      let x = ax, y = ay;
      c.strokeStyle = arc ? '#ffffff' : 'rgba(94,240,255,0.9)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x, y);
      for (let i = 1; i <= 6; i++) {
        const k = i / 6;
        x = ax + (bx - ax) * k + (i < 6 ? (Math.random() - 0.5) * 6 : 0);
        y = ay + (by - ay) * k + (i < 6 ? (Math.random() - 0.5) * 6 : 0);
        c.lineTo(Math.round(x) + 0.5, Math.round(y) + 0.5);
      }
      c.stroke();
    }
    // le boîtier s'illumine peu à peu
    c.fillStyle = `rgba(94,240,255,${0.15 + 0.25 * Math.min(1, cut.t / 2)})`;
    c.fillRect(bx - 6, by - 6, 12, 12);
  }

  /** L'objet ramassé brandi au-dessus de la tête, ou un « ! » pour un indice. */
  renderPop(hx: number, hy: number) {
    const pop = this.pop;
    if (!pop) return;
    const c = this.ctx;
    const k = Math.min(1, pop.t / 0.35);
    const fade = pop.t > 1.1 ? Math.max(0, 1 - (pop.t - 1.1) / 0.3) : 1;
    c.globalAlpha = fade;
    if (pop.kind === 'item') {
      const y = Math.round(hy - 6 - k * 12);
      // rayons de lumière
      c.fillStyle = 'rgba(255,236,160,0.5)';
      const spin = pop.t * 3;
      for (let i = 0; i < 8; i++) {
        const a = spin + (i * Math.PI) / 4;
        c.fillRect(Math.round(hx + 8 + Math.cos(a) * 11), Math.round(y + 8 + Math.sin(a) * 11), 1, 1);
      }
      c.drawImage(iconCanvas(pop.id), Math.round(hx), y);
    } else {
      const y = Math.round(hy - 10 - k * 4);
      c.fillStyle = '#14101c';
      c.fillRect(hx + 5, y, 6, 9);
      c.fillStyle = '#fff4d6';
      c.fillRect(hx + 6, y + 1, 4, 7);
      c.fillStyle = '#e8622c';
      c.fillRect(hx + 7, y + 2, 2, 3);
      c.fillRect(hx + 7, y + 6, 2, 1);
    }
    c.globalAlpha = 1;
  }

  renderFx(ox: number, oy: number) {
    const c = this.ctx;
    for (const f of this.fx) {
      const a = Math.min(1, f.life / (f.max * 0.5));
      if (f.life > f.max) continue;
      c.globalAlpha = a;
      const x = Math.round(f.x - ox), y = Math.round(f.y - oy);
      if (f.kind === 'heart') {
        c.fillStyle = '#1c1020';
        c.fillRect(x - 1, y, 7, 3); c.fillRect(x, y + 3, 5, 1); c.fillRect(x + 1, y + 4, 3, 1); c.fillRect(x + 2, y + 5, 1, 1);
        c.fillRect(x, y - 1, 2, 1); c.fillRect(x + 3, y - 1, 2, 1);
        c.fillStyle = '#ff6b8a';
        c.fillRect(x, y, 2, 3); c.fillRect(x + 3, y, 2, 3); c.fillRect(x + 1, y + 1, 3, 3); c.fillRect(x + 2, y + 4, 1, 1);
        c.fillStyle = '#ffc2d0';
        c.fillRect(x, y, 1, 1);
      } else if (f.kind === 'z') {
        c.fillStyle = '#e8f4ff';
        c.fillRect(x, y, 3, 1); c.fillRect(x + 1, y + 1, 1, 1); c.fillRect(x, y + 2, 3, 1);
      } else if (f.kind === 'spark') {
        c.fillStyle = '#fff2a0';
        c.fillRect(x, y - 1, 1, 3); c.fillRect(x - 1, y, 3, 1);
      } else if (f.kind === 'smoke') {
        const age = 1 - f.life / f.max;
        const size = 2 + Math.floor(age * 5);
        c.globalAlpha = 0.28 * (1 - age);
        c.fillStyle = '#5a5560';
        c.fillRect(x - (size >> 1), y - (size >> 1), size, size);
      } else if (f.kind === 'steam') {
        const age = 1 - f.life / f.max;
        const size = 1 + Math.floor(age * 4);
        c.globalAlpha = 0.45 * (1 - age);
        c.fillStyle = '#f2f4f8';
        c.fillRect(x - (size >> 1), y - (size >> 1), size, size);
      } else if (f.kind === 'ember') {
        c.fillStyle = (f.max * 1000) % 3 < 0.9 ? '#fff0a0' : '#ff8a3d';
        c.fillRect(x, y, 1, 1);
      } else if (f.kind === 'zap') {
        c.fillStyle = Math.random() < 0.5 ? '#ffffff' : '#5ef0ff';
        c.fillRect(x, y, 1, 1);
      } else {
        c.fillStyle = '#c9a26a';
        c.fillRect(x, y, 1, 1);
      }
    }
    c.globalAlpha = 1;
    // l'écrou en vol, ou posé au sol
    if (this.nut) {
      const n = this.nut;
      const t = Math.min(1, n.t);
      const x = n.fx + (n.tx - n.fx) * t;
      const y = n.fy + (n.ty - n.fy) * t - Math.sin(Math.PI * t) * 14;
      c.fillStyle = '#1c1020';
      c.fillRect(Math.round(x - ox) - 2, Math.round(y - oy) - 2, 4, 4);
      c.fillStyle = '#c3c9d3';
      c.fillRect(Math.round(x - ox) - 1, Math.round(y - oy) - 1, 2, 2);
    }
  }

  // ---------- vagues de chaleur ----------
  /** Intensité visuelle de la vague, de 0 à 1. */
  heatK(): number {
    const t = this.heatT;
    let k = 0;
    if (this.heatPhase === 'warn') k = 0.12 + 0.45 * (t / HEAT_WARN);
    else if (this.heatPhase === 'wave') k = 0.6 + 0.4 * Math.min(1, t / 3);
    else if (this.heatPhase === 'fade') k = 0.6 * (1 - t / HEAT_FADE);
    return Math.max(0, Math.min(1, k * (0.75 + 0.25 * this.heatStrength)));
  }

  startHeat(kind: string, strength: number) {
    this.heatPhase = 'warn';
    this.heatT = 0;
    this.heatKind = kind;
    this.heatStrength = strength;
    this.heatSaid = false;
    if (this.pixelMode === 'rest') this.pixelMode = 'sit';
    if (this.pixel) sfx.pixelWhine();
  }

  maybeStartHeat(dt: number) {
    if (this.heatPhase !== 'none' || !this.map.outdoor || this.cut || this.rescue || this.wake || this.fetch) return;
    if (!ch().features.heatWaves) return;
    const w = ch().hooks.heatTrigger?.(this, dt);
    if (w) this.startHeat(w.kind as typeof this.heatKind, w.strength);
  }

  endHeat() {
    const kind = this.heatKind;
    this.heatPhase = 'none';
    this.heatT = 0;
    ch().hooks.onHeatEnd?.(this, kind);
    this.save();
  }

  /** À l'ombre d'un mur ou d'un bâtiment (la case juste au-dessus est un mur). */
  inShade(): boolean {
    return ['#', 'K', 'X', 'Y', 'W', 'N'].includes(charAt(this.map, this.x, this.y - 1));
  }

  updateHeat(dt: number) {
    if (this.rescue) this.updateRescue(dt);
    if (this.wake) this.updateWake(dt);
    const frozen = this.busy;
    const outside = this.map.outdoor && !this.map.dark;
    if (!frozen) {
      if (outside) this.outdoorTime += dt;
      this.maybeStartHeat(dt);
      if (this.heatPhase !== 'none') {
        this.heatT += dt;
        if (this.heatPhase === 'warn' && this.heatT >= HEAT_WARN) { this.heatPhase = 'wave'; this.heatT = 0; }
        else if (this.heatPhase === 'wave' && this.heatT >= HEAT_WAVE) { this.heatPhase = 'fade'; this.heatT = 0; }
        else if (this.heatPhase === 'fade' && this.heatT >= HEAT_FADE) this.endHeat();
      }
    }
    // la jauge : elle monte au soleil pendant la vague, redescend à l'abri
    if (this.heatPhase === 'wave' && outside && !frozen && !this.rescue) {
      let rate = 0.085 * this.heatStrength;
      if (this.items.has('combinaison')) rate *= this.flags.has('heliosOn') ? 0.75 : 0.35;
      if (this.inShade()) rate *= 0.5;
      this.heatGauge += rate * dt;
    } else if (!this.rescue && (!frozen || !outside)) {
      this.heatGauge = Math.max(0, this.heatGauge - (outside ? 0.1 : 0.3) * dt);
    }
    if (this.heatKind === 'wave1' || !this.pixel) {
      // pas encore de Pixel pour te ramener : on ne peut pas s'évanouir
      this.heatGauge = Math.min(this.heatGauge, 0.93);
      if (this.heatKind === 'wave1' && this.heatGauge > 0.7 && !this.heatSaid && !frozen) {
        this.heatSaid = true;
        ui.say(['Il fait trop chaud… Je dois rentrer au labo, vite !']);
      }
    }
    if (this.heatGauge >= 1 && this.pixel && !this.rescue && !frozen) this.startRescue();
    // le cœur qui cogne
    if (this.heatGauge > 0.55 && !this.rescue) {
      this.beatTimer -= dt;
      if (this.beatTimer <= 0) {
        this.beatTimer = 1.15 - this.heatGauge * 0.5;
        heartbeat(this.heatGauge);
      }
    }
    // sons
    this.heatSoundTimer -= dt;
    if (this.heatSoundTimer <= 0) {
      this.heatSoundTimer = 0.2;
      const muffle = outside ? 1 : 0.35;
      let siren = 0, rumble = 0;
      if (this.heatPhase === 'warn') { siren = 0.35 + 0.65 * (this.heatT / HEAT_WARN); rumble = 0.4 * (this.heatT / HEAT_WARN); }
      else if (this.heatPhase === 'wave') { siren = Math.max(0, 0.6 - this.heatT / 10); rumble = 1; }
      else if (this.heatPhase === 'fade') rumble = 1 - this.heatT / HEAT_FADE;
      setHeatSound(siren * muffle, rumble * muffle);
    }
    // vapeur sur le lac pendant la vague qui l'assèche, braises dans l'air
    const k = this.heatK();
    this.steamTimer -= dt;
    if (this.steamTimer <= 0 && outside && k > 0.3) {
      this.steamTimer = 0.08;
      if (this.heatKind === 'wave2' && this.map.dryFlag && this.heatPhase !== 'warn') {
        for (let n = 0; n < 6; n++) {
          const x = this.x + Math.floor(Math.random() * 21) - 10, y = this.y + Math.floor(Math.random() * 15) - 7;
          if (charAt(this.map, x, y) === '~') {
            this.fx.push({ kind: 'steam', x: x * T + Math.random() * T, y: y * T + 8, vx: (Math.random() - 0.5) * 6, vy: -10 - Math.random() * 8, life: 1.6, max: 1.6 });
            break;
          }
        }
      }
      if (this.heatPhase === 'wave' && Math.random() < 0.4) {
        this.fx.push({ kind: 'ember', x: this.x * T + (Math.random() - 0.5) * view.w, y: this.y * T + (Math.random() - 0.3) * view.h, vx: 8 + Math.random() * 12, vy: -6 - Math.random() * 10, life: 1.4, max: 1.4 + Math.random() * 0.003 });
      }
      // Pixel surchauffe : de la vapeur sort de son panneau
      if (this.pixel && this.heatPhase === 'wave' && Math.random() < 0.5) {
        const [px, py] = this.pixelPixel();
        this.fx.push({ kind: 'steam', x: px + 6 + Math.random() * 4, y: py + 5, vx: (Math.random() - 0.5) * 4, vy: -12, life: 0.8, max: 0.8 });
      }
    }
    // Pixel gémit plus souvent quand la chaleur monte
    if (this.pixel && outside && this.heatPhase !== 'none' && !this.rescue) {
      this.whineTimer -= dt;
      if (this.whineTimer <= 0) {
        this.whineTimer = this.heatPhase === 'wave' ? 2.5 + Math.random() * 2 : 4 + Math.random() * 3;
        sfx.pixelWhine();
      }
    }
    this.updateHeatBanner(outside);
  }

  updateHeatBanner(outside: boolean) {
    if (this.rescue || this.wake) return ui.setHeatBanner(null);
    if (this.heatPhase === 'warn') {
      const left = Math.ceil(HEAT_WARN - this.heatT);
      return outside ? ui.setHeatBanner(`⚠ Abrite-toi ! ${left} s`, 'warn') : ui.setHeatBanner('Une sirène, dehors… Reste à l’abri.', 'safe');
    }
    if (this.heatPhase === 'wave') return outside ? ui.setHeatBanner('☀ VAGUE DE CHALEUR !', 'wave') : ui.setHeatBanner('À l’abri. La vague passe dehors.', 'safe');
    if (this.heatPhase === 'none' && this.flags.has('heatForecast') && this.flags.has('heliosOn') && this.cycleTimer < 28 && outside) {
      return ui.setHeatBanner('Indice de chaleur en hausse…', 'info');
    }
    ui.setHeatBanner(null);
  }

  // ---------- le sauvetage par Pixel ----------
  startRescue() {
    const p = this.pixel!;
    this.locked = true;
    releaseAll();
    this.heatGauge = 1;
    this.pixelMode = 'rescue';
    p.walk = null;
    const quick = this.flags.has('rescued');
    // l'abri ouvert le plus proche, à pied
    let best: { path: [number, number][]; door: MapObject } | null = null;
    for (const o of this.map.objects) {
      if (!o.door || !this.doorOpen(o) || ch().maps[o.door.to]?.outdoor !== false) continue;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const tx = o.x + dx, ty = o.y + dy;
        if (this.blocked(tx, ty)) continue;
        const path = tx === this.x && ty === this.y ? [] : this.pixelPath([this.x, this.y], [tx, ty], true, 80);
        if (path && (!best || path.length < best.path.length)) best = { path, door: o };
      }
    }
    this.count('rescue');
    this.rescue = { stage: 'fall', t: 0, path: best?.path ?? [], i: 0, max: quick ? 5 : 8, door: best?.door ?? null, quick };
    sfx.bump();
    heartbeat(1);
  }

  updateRescue(dt: number) {
    const r = this.rescue!;
    const p = this.pixel!;
    r.t += dt;
    if (r.stage === 'fall' && r.t > (r.quick ? 0.6 : 1.8)) {
      // Pixel accourt : il se place sur la première case du chemin, face au héros
      r.stage = 'fetch';
      r.t = 0;
      const first = r.path[0];
      if (first && !(p.x === first[0] && p.y === first[1])) {
        const way = this.pixelPath([p.x, p.y], first, false, 12) ?? [first];
        this.walkPixel(way, r.quick ? 8 : 5);
      }
    }
    if (r.stage === 'fetch' && !p.walk && r.t > (r.quick ? 0.1 : 0.5)) {
      r.stage = 'drag';
      r.t = 0;
      r.i = 0;
      if (!r.path.length) r.stage = 'out';
      else this.dragStep();
    }
    if (r.stage === 'drag') {
      const d = this.drag;
      if (d) {
        d.t += dt / d.dur;
        if (d.t >= 1) {
          this.drag = null;
          r.i += 1;
          if (r.i >= r.path.length || r.i >= r.max) r.stage = 'out';
          else this.dragStep();
        }
      }
    }
    if (r.stage === 'out' && r.t >= 0) {
      r.t = -999; // une seule fois
      const door = r.door;
      ui.fade(() => {
        const to = door?.door ? door.door : ch().shelter;
        this.map = ch().maps[to.to];
        this.x = to.x;
        this.y = to.y;
        this.dir = 'down';
        this.moving = null;
        this.drag = null;
        this.outdoorTime = 0;
        this.heatGauge = 0;
        // Pixel s'effondre à côté du héros
        const spots: [number, number][] = [[this.x + 1, this.y], [this.x - 1, this.y], [this.x, this.y - 1], [this.x, this.y + 1]];
        const spot = spots.find(([x, y]) => this.pixelFree(x, y)) ?? [this.x, this.y];
        this.pixel = { x: spot[0], y: spot[1], dir: spot[0] < this.x ? 'right' : 'left', moving: null };
        this.prints = [];
        ui.showPlace(this.map.name);
        this.startMusic();
        this.rescue = null;
        this.wake = { t: 0, first: !r.quick, stood: -1 };
      });
    }
  }

  /** Un pas du sauvetage : Pixel recule d'une case en tirant, le héros glisse derrière lui. */
  dragStep() {
    const r = this.rescue!;
    const p = this.pixel!;
    const to = r.path[r.i];
    const dur = r.quick ? 0.17 : 0.6;
    // traînée dans la poussière
    this.prints.push({ x: this.x, y: this.y, dir: this.dir, life: 12, drag: true });
    this.drag = { fx: this.x, fy: this.y, t: 0, dur };
    this.x = to[0];
    this.y = to[1];
    const next = r.path[r.i + 1] ?? (r.door ? [r.door.x, r.door.y] as [number, number] : null);
    if (next) {
      p.walk = { from: [p.x, p.y], path: [next], t: 0, speed: 1 / dur };
      p.dir = next[0] > p.x ? 'left' : next[0] < p.x ? 'right' : this.x > p.x ? 'right' : 'left'; // il recule, la tête vers le héros
    }
    for (let n = 0; n < 2; n++)
      this.fx.push({ kind: 'dust', x: this.x * T + 4 + Math.random() * 8, y: this.y * T + 13, vx: (Math.random() - 0.5) * 20, vy: -12, life: 0.4, max: 0.4 });
  }

  updateWake(dt: number) {
    const w = this.wake!;
    w.t += dt;
    if (w.stood < 0 && w.t > 1.6 && !ui.dialogOpen()) {
      const stand = () => {
        this.wake!.stood = this.wake!.t;
        this.locked = false;
      };
      if (w.first) {
        w.stood = 0; // en attente du dialogue
        ui.say(
          ['…', 'J’ai perdu connaissance. Il faisait si chaud…', 'Pixel m’a traîné jusqu’ici, à l’abri.', 'Il est à bout de forces. Son œil vacille.'],
          () => { this.wake!.stood = this.wake!.t; this.locked = false; },
        );
      } else {
        ui.toast(UI().toast.rescued);
        stand();
      }
    }
    if (w.stood > 0 && w.t > w.stood + 2.6) {
      this.wake = null;
      this.pixelMode = 'follow';
      this.flags.add('rescued');
      sfx.pixelHappy();
      this.save();
    }
  }

  // ---------- scènes de Pixel : chatière, conduit, énergie ----------
  startCut(kind: 'pixelFlap' | 'pixelVent' | 'pixelPower' | 'pixelCar', then?: () => void) {
    const id = ch().cutTargets[kind] ?? '';
    const obj = this.map.objects.find((o) => o.id === id);
    const p = this.pixel;
    if (!p || !obj) return then?.();
    // la case libre la plus proche devant l'objet (de préférence juste en dessous)
    const spots: [number, number][] = [[obj.x, obj.y + 1], [obj.x - 1, obj.y], [obj.x + 1, obj.y], [obj.x - 1, obj.y + 1], [obj.x + 1, obj.y + 1]];
    let path: [number, number][] | null = null;
    for (const s of spots) {
      if (s[0] === p.x && s[1] === p.y) { path = []; break; }
      if (!this.pixelFree(s[0], s[1])) continue;
      path = this.pixelPath([p.x, p.y], s, false, 12);
      if (path) break;
    }
    if (!path) return then?.();
    this.locked = true;
    releaseAll();
    this.idle = 0;
    this.pixelMode = 'cut';
    this.cut = { kind, obj, stage: 'go', t: 0, snd: 0, then };
    this.walkPixel(path, 3.4);
  }

  updateCut(dt: number) {
    const cut = this.cut;
    const p = this.pixel;
    if (!cut || !p) return;
    if (cut.stage === 'go' && !p.walk) {
      cut.stage = 'act';
      cut.t = 0;
      if (cut.obj.x !== p.x) p.dir = cut.obj.x > p.x ? 'right' : 'left';
      if (cut.kind === 'pixelPower') sfx.zap();
    }
    if (cut.stage === 'act') {
      cut.t += dt;
      cut.snd -= dt;
      const ox = cut.obj.x * T + 8, oy = cut.obj.y * T + 8;
      if (cut.kind === 'pixelPower') {
        if (cut.snd <= 0) {
          cut.snd = 0.07;
          this.fx.push({ kind: 'zap', x: ox + (Math.random() - 0.5) * 12, y: oy + (Math.random() - 0.5) * 10, vx: (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 30, life: 0.35, max: 0.35 });
        }
        if (cut.t > 2.3) this.endCutAct();
      } else {
        // il disparaît dans la chatière ou le conduit… on l'entend s'activer… il revient
        if (cut.t > 0.6 && cut.t < 2.5 && cut.snd <= 0) {
          cut.snd = cut.kind === 'pixelVent' ? 0.32 + Math.random() * 0.2 : 0.22;
          if (cut.kind === 'pixelVent') {
            sfx.clank();
            this.fx.push({ kind: 'dust', x: ox + (Math.random() - 0.5) * 10, y: oy + 4, vx: (Math.random() - 0.5) * 20, vy: -6, life: 0.6, max: 0.6 });
          } else sfx.scratch();
        }
        if (cut.t > 3.2) this.endCutAct();
      }
    }
    if (cut.stage === 'back' && !p.walk) {
      this.cut = null;
      this.locked = false;
      this.pixelMode = 'follow';
      this.facePixelToHero();
      sfx.pixelHappy();
      cut.then?.();
    }
  }

  endCutAct() {
    const cut = this.cut!;
    const p = this.pixel!;
    cut.stage = 'back';
    const [dx, dy] = DELTA[this.dir];
    const spots: [number, number][] = [[this.x - dx, this.y - dy], [this.x + dy, this.y + dx], [this.x - dy, this.y - dx], [this.x + dx, this.y + dy]];
    for (const s of spots) {
      if (s[0] === p.x && s[1] === p.y) return this.walkPixel([], 3.4);
      if (!this.pixelFree(s[0], s[1])) continue;
      const path = this.pixelPath([p.x, p.y], s, false, 12);
      if (path) return this.walkPixel(path, 3.4);
    }
    this.walkPixel([], 3.4);
  }

  /** Visibilité de Pixel pendant qu'il passe par la chatière ou le conduit (0 caché, 1 visible). */
  pixelVisibility(): number {
    const cut = this.cut;
    if (!cut || cut.stage !== 'act' || cut.kind === 'pixelPower') return 1;
    if (cut.t < 0.6) return 1 - cut.t / 0.6;
    if (cut.t < 2.6) return 0;
    return Math.min(1, (cut.t - 2.6) / 0.5);
  }

  /** L'objet qui tremble (porte, conduit) pendant que Pixel s'y affaire. */
  shakeOf(obj: MapObject): number {
    const cut = this.cut;
    if (!cut || cut.stage !== 'act' || cut.obj !== obj || cut.kind === 'pixelPower') return 0;
    if (cut.t < 0.7 || cut.t > 2.5) return 0;
    return Math.floor(this.time * 18) % 3 === 0 ? 1 : 0;
  }

  // ---------- sac à dos ----------
  useItem(id: string) {
    ui.setBag(false);
    if (ch().hooks.useItem?.(this, id)) return;
    if (id === 'pelle') return this.dig();
    if (id === 'ecrou') return this.throwNut();
    if (/^memo[1-6]$/.test(id)) return this.plugMemory(Number(id.slice(4)));
    const it = ch().items[id];
    ui.say([it ? it.text : '…']);
  }










  dig() {
    this.heroCrouch = 0.9;
    if (this.pixel && !this.pixel.walk) {
      this.pixelMode = 'dig';
      this.pixelTimer = 1.4;
      // Pixel se tourne vers toi et gratte le sol à ses pieds
      this.pixel.dir = this.x >= this.pixel.x ? 'right' : 'left';
    }
    ch().hooks.dig?.(this);
  }



  // ---------- API offerte aux scripts de l'histoire ----------
  api: Api = {
    has: (f) => this.flags.has(f),
    set: (f) => {
      this.flags.add(f);
      this.refreshQuestions(false);
      this.save();
    },
    hasItem: (id) => this.items.has(id),
    item: (id) => {
      if (this.items.has(id)) return;
      this.items.add(id);
      ui.toast(UI().toast.item(ch().items[id]?.name ?? id));
      this.pop = { kind: 'item', id, t: 0 };
      sfx.item();
      document.getElementById('btn-bag')?.classList.add('fresh');
      this.save();
    },
    clue: (id) => this.addClue(id),
    say: (lines, then) => ui.say(lines, then),
    keypad: (title, cb) => {
      releaseAll();
      ui.openKeypad(title, cb);
    },
    sfx: (name) => sfx[name](),
    ui: (kind, then) => {
      releaseAll();
      if (kind === 'switches') ui.openSwitches(ch().switches.labels, ch().switches.order, () => then?.());
      else if (kind === 'pixelFlap' || kind === 'pixelVent' || kind === 'pixelPower' || kind === 'pixelCar') this.startCut(kind, then);
      else if (kind === 'archives')
        ui.openTerminal({
          folders: ch().archives,
          code: ch().archiveCode,
          loggedIn: this.flags.has('archLogin'),
          unlocked: new Set(ch().archives.filter((f) => this.flags.has('archUnlock_' + f.id)).map((f) => f.id)),
          onEvent: (ev) => {
            this.flags.add(ev === 'login' ? 'archLogin' : ev === 'azura' ? 'archAzura' : ev.startsWith('unlock:') ? 'archUnlock_' + ev.slice(7) : 'arch_' + ev);
            this.save();
          },
          onClose: then,
        });
      else if (kind === 'orbit') ui.openViewer('Carte des orbites', ui.orbitChart(), then);
      else ui.openViewer('Grille de décodage', ui.codebookTable(), then);
    },
  };

  /** Appelé quand la scène finale est terminée (main.ts revient à l'écran titre). */
  onFinished: () => void = () => {};

  startMusic() {
    // musique principale par défaut ; une berceuse plus douce chez Betti
    playTheme(ch().music(this.map));
  }

  known(id: string) {
    return this.clues.has(id) || this.flags.has(id);
  }

  addClue(id: string) {
    if (this.clues.has(id)) return;
    this.clues.add(id);
    this.fresh.add(id);
    const c = ch().clues.find((x) => x.id === id);
    ui.toast(UI().toast.clue(c?.title ?? id));
    if (this.pop?.kind !== 'item') this.pop = { kind: 'clue', id, t: 0 };
    sfx.clue();
    document.getElementById('btn-journal')?.classList.add('fresh');
    this.refreshQuestions(false);
    this.save();
  }

  /** Ouvre ou résout les questions du journal selon ce qui est connu. */
  refreshQuestions(silent: boolean) {
    for (const q of ch().questions) {
      const open = q.opensWith.some((c) => this.clues.has(c));
      const solved = open && this.known(q.answeredBy);
      if (open && !this.openQ.has(q.id)) {
        this.openQ.add(q.id);
        if (!silent && !solved) {
          this.fresh.add(q.id);
          window.setTimeout(() => ui.toast(UI().toast.newQuestion(q.ask)), 1400);
        }
      }
      if (solved && !this.solvedQ.has(q.id)) {
        this.solvedQ.add(q.id);
        if (!silent) {
          this.fresh.add(q.id);
          window.setTimeout(() => ui.toast(UI().toast.solvedQuestion(q.ask)), 1400);
          document.getElementById('btn-journal')?.classList.add('fresh');
        }
      }
    }
  }

  openJournal() {
    ui.renderJournal(this.clues, this.fresh, this.openQ, this.solvedQ, (id) => this.flags.has(id) || this.items.has(id),
      ch().achievements.map((a) => ({ title: a.title, text: a.text, done: this.flags.has(`ach_${a.id}`), progress: `${Math.min(a.goal, this.counters[a.counter] ?? 0)}/${a.goal}` })),
      (n) => this.replayMemory(n), ch().hooks.journalFade?.(this));
    ui.setJournal(true);
    releaseAll();
    // tout ce qui vient d'être affiché est désormais « lu »
    this.fresh.clear();
    document.getElementById('btn-journal')?.classList.remove('fresh');
    this.save();
  }

  openBag() {
    ui.renderBag([...this.items], (id) => this.useItem(id), this.flags.has('sondeOn'), !!this.pixel);
    ui.setBag(true);
    releaseAll();
    document.getElementById('btn-bag')?.classList.remove('fresh');
  }

  // ---------- rendu ----------
  tileName(x: number, y: number): string {
    const m = this.map;
    const mark = m.marks?.find((k) => k.x === x && k.y === y);
    if (mark) return mark.sprite;
    const cc = charAt(m, x, y);
    const below = y + 1 >= m.height ? cc : charAt(m, x, y + 1);
    if (cc === '#' && m.skins) {
      const sk = m.skins.find((k) => x >= k.x && x < k.x + k.w && y >= k.y && y < k.y + k.h);
      if (sk) return `${sk.style}${below === '#' && y + 1 < sk.y + sk.h ? 'Top' : 'Front'}`;
    }
    const custom = ch().hooks.tileName?.(this, cc, x, y, below);
    if (custom) return custom;
    switch (cc) {
      case 'H': return 'pad';
      case 'N': return m.solidBase ?? 'pad';
      case '.': return 'dust';
      case '"': return 'grass';
      case ',': return 'asphalt';
      case '-': return 'road';
      case '~':
        if (m.dryFlag && this.flags.has(m.dryFlag)) return 'mud';
        return Math.floor(this.time * 1.6 + (x + y) * 0.35) % 2 ? 'toxic1' : 'toxic0';
      case '*': return 'rubble';
      case '|': return 'fence';
      case 'T': return 'tree';
      case 'C': return 'car';
      case 'S': return this.flags.has(`dug:${this.map.id}:${x},${y}`) ? 'hole' : 'sand';
      case 'P': return 'panel';
      case 'v': return 'deadPlants';
      case '=': return 'labFloor';
      case '#': return below === '#' ? 'wallTop' : 'wallFront';
      case 'X': return below === 'X' ? 'labWallTop' : 'labWallFront';
      case 'Y': return below === 'Y' ? 'wallpaperTop' : 'wallpaperFront';
      case 'K': return below === 'K' ? 'plankTop' : 'plankFront';
      case 'W': return below === 'W' ? 'metroWallTop' : 'metroWallFront';
      case 'w': return 'woodFloor';
      case 'm': return 'platform';
      case '_': return 'platformEdge';
      case 'r': return 'rails';
      case 'k': return 'sky';
      case 'g': return 'grating';
      default: return 'dust';
    }
  }

  heroPixel(): [number, number] {
    if (this.drag) {
      const t = Math.min(1, this.drag.t);
      return [(this.drag.fx + (this.x - this.drag.fx) * t) * T, (this.drag.fy + (this.y - this.drag.fy) * t) * T];
    }
    if (!this.moving) return [this.x * T, this.y * T];
    const t = Math.min(1, this.moving.t);
    return [(this.moving.fx + (this.x - this.moving.fx) * t) * T, (this.moving.fy + (this.y - this.moving.fy) * t) * T];
  }

  pixelPixel(): [number, number] {
    const p = this.pixel!;
    if (p.walk && p.walk.path.length) {
      const [ax, ay] = p.walk.from;
      const [bx, by] = p.walk.path[0];
      const t = Math.min(1, p.walk.t);
      return [(ax + (bx - ax) * t) * T, (ay + (by - ay) * t) * T];
    }
    if (!p.moving || !this.moving) return [p.x * T, p.y * T];
    const t = Math.min(1, this.moving.t);
    return [(p.moving.fx + (p.x - p.moving.fx) * t) * T, (p.moving.fy + (p.y - p.moving.fy) * t) * T];
  }

  render() {
    const c = this.ctx;
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#05060c';
    c.fillRect(0, 0, view.w, view.h);
    if (this.blackout) return;

    const [hx, hy] = this.heroPixel();
    const mw = this.map.width * T;
    const mh = this.map.height * T;
    // caméra toujours centrée sur le héros, comme dans Pokémon (au-delà du bord : décor de ruines)
    const camX = hx + T / 2 - view.w / 2;
    const visH = view.h - view.padBottom; // on garde le héros au-dessus des commandes
    const camY = hy + T / 2 - visH / 2;
    const ox = Math.round(camX);
    const oy = Math.round(camY);

    const x0 = Math.floor(ox / T) - 1;
    const y0 = Math.floor(oy / T) - 1;
    const vis: [string, number, number][] = [];
    const npcs: MapObject[] = [];
    for (let y = y0; y <= y0 + view.h / T + 2; y++) {
      for (let x = x0; x <= x0 + view.w / T + 2; x++) {
        if (x < 0 || y < 0 || x >= this.map.width || y >= this.map.height) {
          // au-delà des bords : le chapitre peut dessiner son propre paysage
          if (ch().hooks.renderVoid?.(this, c, x, y, x * T - ox, y * T - oy)) continue;
          const voidTile = this.map.voidTile ?? (this.map.outdoor ? 'rubble' : '');
          if (voidTile) c.drawImage(tile(voidTile, hash(x, y)), x * T - ox, y * T - oy);
          continue;
        }
        const obj = this.objAt(x, y);
        if (obj?.npc) npcs.push(obj);
        const sprite = obj && !obj.npc ? this.objSprite(obj) : '';
        const name = sprite || this.tileName(x, y);
        const sh = obj ? this.shakeOf(obj) : 0;
        c.drawImage(tile(name, hash(x, y)), x * T - ox + sh, y * T - oy);
        vis.push([name, x, y]);
      }
    }
    ch().hooks.renderOverlay?.(this, c, ox, oy, x0, y0);
    this.renderShadows(vis, ox, oy);
    this.renderPrints(ox, oy);
    this.renderAmbient(vis, ox, oy);

    // grands décors, alignés sur le bas de leur emprise
    for (const d of this.map.decals ?? []) {
      const img = DECALS[d.kind] ??
        (d.kind === 'shuttle' ? this.decalShuttle : d.kind === 'dish' ? this.decalDish : d.kind === 'radioTower' ? this.decalRadio
        : d.kind === 'train' ? this.decalTrain : d.kind === 'bigTree' ? this.decalBigTree : this.decalTower);
      const left = d.x * T - ox, top = (d.y + d.h) * T - img.height - oy;
      {
        // une ombre douce au pied des grands décors
        c.fillStyle = 'rgba(0,0,0,0.22)';
        c.beginPath();
        c.ellipse(left + img.width / 2 + 3, top + img.height - 2, img.width * 0.44, 4, 0, 0, Math.PI * 2);
        c.fill();
      }
      c.drawImage(img, left, top);
      this.animateDecal(d.kind, left, top, img.width, img.height);
    }

    // indicateur au-dessus de l'objet regardé (dessiné après les personnages : toujours au premier plan)
    const drawIndicator = () => {
    if (!this.busy && !this.moving) {
      const [fx, fy] = this.facing();
      const obj = this.objAt(fx, fy);
      if (obj?.script) {
        const bob = Math.round(Math.sin(this.time * 6) * 1.5);
        const px = fx * T - ox + 6;
        const py = fy * T - oy - 7 + bob;
        c.fillStyle = '#14101c';
        c.fillRect(px - 1, py - 1, 6, 7);
        c.fillStyle = '#fff4d6';
        c.fillRect(px, py, 4, 5);
        c.fillStyle = '#14101c';
        c.fillRect(px + 1, py + 1, 2, 2);
        c.fillRect(px + 1, py + 4, 2, 1);
      }
    }
    };

    let frame = 0;
    if (this.moving && this.moving.t < 0.75) frame = this.steps % 2 ? 1 : 2;
    else if (this.heroCrouch > 0) frame = 3;
    if (this.rescue || (this.wake && this.wake.stood <= 0)) frame = 5;
    if (ch().hooks.heroWalking?.(this)) frame = Math.floor(this.time * 7) % 2 ? 1 : 2;
    else if (!this.moving && this.idle > 1.5 && Math.floor(this.time / 0.9) % 2) frame = 4;
    const suit = this.items.has('combinaison');
    // les habitants : derrière le héros s'ils sont plus haut sur l'écran, devant sinon
    const drawNpc = (o: MapObject) => {
      const look = ch().people?.[o.npc!.look];
      if (!look) return;
      const dir = this.npcFace.get(o.id) ?? o.npc!.dir;
      const step = this.npcStep.get(o.id);
      const k = step ? Math.min(1, step.t) : 1;
      const px = step ? (step.fx + (o.x - step.fx) * k) * T : o.x * T;
      const py = step ? (step.fy + (o.y - step.fy) * k) * T : o.y * T;
      const f = step ? (k < 0.5 ? 1 : 2) : Math.floor(this.time / 1.1 + (o.x * 3 + o.y) * 0.37) % 2 ? 4 : 0;
      c.drawImage(person(look, dir, f), Math.round(px - ox), Math.round(py - oy) - 3);
    };
    for (const o of npcs) if (o.y * T <= hy + 1) drawNpc(o);
    const drawHero = () => {
      if (this.heroAlpha <= 0) return;
      c.globalAlpha = this.heroAlpha;
      c.drawImage(hero(this.dir, frame, suit, ch().heroLook), Math.round(hx - ox), Math.round(hy - oy) - (frame === 5 ? 0 : 3));
      c.globalAlpha = 1;
    };
    if (this.pixel) {
      const [px, py] = this.pixelPixel();
      const pdir = this.pixel.dir === 'left' ? 'left' : 'right';
      const look = this.pixelLook();
      // dans le noir, immobile, il tremble
      const shiver = look.pose === 'scared' && !this.pixel.walk && !this.moving ? Math.floor(this.time * 14) % 2 : 0;
      const carrying = this.fetch?.stage === 'back';
      const vis = this.pixelVisibility();
      const drawDog = () => {
        if (vis <= 0) return;
        let dx = Math.round(px - ox) + shiver, dy = Math.round(py - oy) - 1;
        if (vis < 1 && this.cut) {
          // il se faufile vers la chatière / le conduit
          dx += Math.round((this.cut.obj.x * T - px) * (1 - vis) * 0.5);
          dy += Math.round((this.cut.obj.y * T - py) * (1 - vis) * 0.5);
          c.globalAlpha = vis;
        }
        c.drawImage(dogSprite(pdir, look), dx, dy);
        c.globalAlpha = 1;
        // une carte pas encore lue dans le sac : la trappe de son flanc clignote
        if (!this.projecting && ch().memories.some((_, i) => this.items.has(`memo${i + 1}`)) && Math.floor(this.time * 2.5) % 2) {
          c.fillStyle = '#ffcf4a';
          c.fillRect(dx + (pdir === 'left' ? 9 : 6), dy + 9, 1, 1);
        }
        if (this.projecting > 0) {
          // le cône de lumière qui sort de son œil
          const ex = dx + (pdir === 'left' ? 4 : 12), ey = dy + 5;
          const dirx = pdir === 'left' ? -1 : 1;
          const a = Math.min(1, this.projecting / 0.4) * (0.35 + 0.1 * Math.sin(this.time * 30));
          c.fillStyle = `rgba(94,240,255,${a})`;
          c.beginPath();
          c.moveTo(ex, ey);
          c.lineTo(ex + dirx * 40, ey - 18);
          c.lineTo(ex + dirx * 40, ey + 14);
          c.closePath();
          c.fill();
          c.fillStyle = '#e8ffff';
          c.fillRect(ex - 1, ey - 1, 2, 2);
        }
        if (this.rescue?.stage === 'drag') {
          // l'écharpe tendue entre la gueule de Pixel et le héros
          const mx = pdir === 'left' ? dx + 1 : dx + 14;
          c.strokeStyle = '#c0423b';
          c.lineWidth = 1;
          c.beginPath();
          c.moveTo(mx + 0.5, dy + 7.5);
          c.lineTo(Math.round(hx - ox) + 8.5, Math.round(hy - oy) + 9.5);
          c.stroke();
        }
        if (carrying) {
          // l'écrou dans la gueule
          const mx = pdir === 'left' ? dx + 0 : dx + 14;
          c.fillStyle = '#1c1020';
          c.fillRect(mx - 1, dy + 6, 4, 3);
          c.fillStyle = '#c3c9d3';
          c.fillRect(mx, dy + 7, 2, 1);
        }
      };
      if (py <= hy) {
        drawDog();
        drawHero();
      } else {
        drawHero();
        drawDog();
      }
    } else drawHero();
    for (const o of npcs) if (o.y * T > hy + 1) drawNpc(o);
    drawIndicator();
    this.renderFx(ox, oy);
    this.renderZap(ox, oy);
    this.renderPop(hx - ox, hy - oy);

    this.renderAtmosphere();
    this.renderHeat();
    if (this.map.dark) {
      this.renderDarkness(hx - ox + T / 2, hy - oy + T / 2 - 2);
      // dans le noir, on devine Pixel à la lueur de son œil
      if (this.pixel && this.time % 3.7 >= 0.12) {
        const [px, py] = this.pixelPixel();
        const shiver = !this.pixel.walk && !this.moving ? Math.floor(this.time * 14) % 2 : 0;
        const ex = Math.round(px - ox) + shiver + (this.pixel.dir === 'left' ? 2 : 12);
        const ey = Math.round(py - oy) - 1 + 6;
        c.fillStyle = 'rgba(94,240,255,0.25)';
        c.fillRect(ex - 1, ey - 1, 4, 4);
        c.fillStyle = '#5ef0ff';
        c.fillRect(ex, ey, 2, 2);
      }
    }
  }

  /** Le noir complet, sauf un halo autour du héros : grand avec la lampe, minuscule sans. */
  renderDarkness(cx: number, cy: number) {
    const c = this.ctx;
    const lamp = this.items.has('lampe');
    const flicker = lamp ? Math.sin(this.time * 9) * 1.5 + Math.sin(this.time * 23) * 0.8 : 0;
    const inner = lamp ? 26 + flicker : 6;
    const outer = lamp ? 64 + flicker : 16;
    const g = c.createRadialGradient(cx, cy, inner, cx, cy, outer);
    g.addColorStop(0, 'rgba(4,3,8,0)');
    g.addColorStop(0.7, 'rgba(4,3,8,0.85)');
    g.addColorStop(1, 'rgba(4,3,8,0.98)');
    c.fillStyle = g;
    c.fillRect(0, 0, view.w, view.h);
    if (lamp) {
      c.fillStyle = 'rgba(255,230,160,0.06)';
      c.beginPath();
      c.arc(cx, cy, inner, 0, Math.PI * 2);
      c.fill();
    }
  }

  /** Une image de toute une carte (sols, objets, ombres, grands décors), sans les personnages :
   *  pour une vue satellite, ou un souvenir de lieu. Optionnellement limitée à un rectangle de cases. */
  mapImage(mapId: string, rect?: { x: number; y: number; w: number; h: number }): HTMLCanvasElement {
    const saved = this.map, savedCtx = this.ctx;
    const m = ch().maps[mapId];
    const r = rect ?? { x: 0, y: 0, w: m.width, h: m.height };
    const cv = document.createElement('canvas');
    cv.width = r.w * T;
    cv.height = r.h * T;
    const c = cv.getContext('2d')!;
    c.imageSmoothingEnabled = false;
    this.map = m;
    this.ctx = c;
    try {
      const ox = r.x * T, oy = r.y * T;
      const vis: [string, number, number][] = [];
      for (let y = r.y; y < r.y + r.h; y++)
        for (let x = r.x; x < r.x + r.w; x++) {
          if (x < 0 || y < 0 || x >= m.width || y >= m.height) {
            if (ch().hooks.renderVoid?.(this, c, x, y, x * T - ox, y * T - oy)) continue;
            const voidTile = m.voidTile ?? (m.outdoor ? 'rubble' : '');
            if (voidTile) c.drawImage(tile(voidTile, hash(x, y)), x * T - ox, y * T - oy);
            continue;
          }
          const obj = this.objAt(x, y);
          const sprite = obj && !obj.npc ? this.objSprite(obj) : '';
          const name = sprite || this.tileName(x, y);
          c.drawImage(tile(name, hash(x, y)), x * T - ox, y * T - oy);
          vis.push([name, x, y]);
        }
      this.renderShadows(vis, ox, oy);
      for (const d of m.decals ?? []) {
        const img = DECALS[d.kind] ??
          (d.kind === 'shuttle' ? this.decalShuttle : d.kind === 'dish' ? this.decalDish : d.kind === 'radioTower' ? this.decalRadio
          : d.kind === 'train' ? this.decalTrain : d.kind === 'bigTree' ? this.decalBigTree : this.decalTower);
        c.drawImage(img, d.x * T - ox, (d.y + d.h) * T - img.height - oy);
      }
    } finally {
      this.map = saved;
      this.ctx = savedCtx;
    }
    return cv;
  }

  objSprite(o: MapObject): string {
    const name = o.spriteWhen && this.flags.has(o.spriteWhen[0]) ? o.spriteWhen[1] : o.sprite;
    return ch().hooks.objectSprite?.(this, name) ?? name;
  }

  newParticle(anywhere: boolean): Particle {
    return {
      x: anywhere ? Math.random() * view.w : -4,
      y: Math.random() * view.h,
      vx: 6 + Math.random() * 10,
      vy: 1 + Math.random() * 4,
      a: 0.15 + Math.random() * 0.35,
    };
  }

  updateParticles(dt: number) {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const gust = 1 + 4 * this.heatK(); // la poussière s'emballe à l'approche d'une vague
      p.x += p.vx * dt * gust;
      p.y += p.vy * dt * gust + Math.sin(this.time * 2 + i) * 0.05;
      if (p.x > view.w + 4 || p.y > view.h + 4) this.particles[i] = this.newParticle(false);
    }
  }

  renderAtmosphere() {
    const c = this.ctx;
    if (ch().hooks.renderAtmosphere?.(this, c, view.w, view.h)) {
      // le chapitre a dessiné sa propre lumière
    } else if (this.map.outdoor) {
      const g = c.createLinearGradient(0, 0, 0, view.h);
      g.addColorStop(0, 'rgba(255,110,40,0.22)');
      g.addColorStop(1, 'rgba(120,30,60,0.12)');
      c.fillStyle = g;
      c.fillRect(0, 0, view.w, view.h);
      for (const p of this.particles) {
        c.fillStyle = `rgba(255,214,160,${p.a})`;
        c.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      }
    } else {
      const flicker = Math.sin(this.time * 23) > 0.96 ? 0.12 : 0;
      c.fillStyle = `rgba(20,40,80,${0.18 + flicker})`;
      c.fillRect(0, 0, view.w, view.h);
    }
    const v = c.createRadialGradient(view.w / 2, view.h / 2, view.h * 0.35, view.w / 2, view.h / 2, view.h * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.55)');
    c.fillStyle = v;
    c.fillRect(0, 0, view.w, view.h);
  }
}
