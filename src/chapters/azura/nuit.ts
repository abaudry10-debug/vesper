// La nuit du jour 4 : Pixel part de Vesper par la liaison 47,2 ; ses données arrivent sur les serveurs du
// centre de clonage. Pendant ce temps, la courbe d'effacement bascule : les colons perdent tout, d'un coup.
// Betti aussi. On l'emmène au centre avec le nouveau corps : Pixel 2.0 s'éveille, et c'est elle qu'on
// recharge en premier, son dessin pour ancre, pendant que Pixel projette le jour du départ.
import { A } from './lang/index.js';
import { openCurveDigital } from './schemas.js';
import { clearVesperFx } from './r7.js';
import { startGlobal } from './ancres.js';
import type { Game } from '../../engine/game.js';
import { sfx } from '../../engine/audio.js';
import * as ui from '../../engine/ui.js';
import { readLegacy } from '../../engine/legacy.js';
import { dogSprite, person, type Dir, type PersonLook } from '../../engine/sprites.js';
import { restoreBag, saveRobot } from './r7.js';
import { setHour } from './time.js';
import { projectMemory, transferMontage } from './souvenirs.js';

/** Sur Vesper, devant l'ordinateur des archives : le transfert de Pixel. */
export function sendPixel(g: Game) {
  ui.say(
    A().nuit.sendPixel,
    () => {
      g.locked = true;
      transferMontage(() => {
        g.locked = false;
        // le vieux corps reste là, éteint, comme au chapitre 1
        const px = g.pixel ?? { x: g.x - 1, y: g.y };
        g.counters.r7bx = px.x;
        g.counters.r7by = px.y;
        g.flags.add('pixelBody');
        g.flags.delete('pixelOn');
        g.pixel = null;
        ui.say(
          A().nuit.px,
          () => backToAzura(g),
        );
      });
    },
  );
}

function backToAzura(g: Game) {
  saveRobot(g);
  g.items.delete('liaison');
  g.flags.delete('pixelOn');
  g.flags.delete('r7On');
  g.flags.add('pixelSent');
  g.flags.add('oubli');
  g.pixel = null;
  setHour(g, 21);
  clearVesperFx(g);
  g.heroAlpha = 1;
  g.warp('pilotes', 8, 3, 'up');
  window.setTimeout(() => {
    // une fois revenu sur Azura (pas avant : tant qu'on est sur Vesper, le sac reste celui du robot)
    restoreBag(g);
    ui.say(
      A().nuit.backToAzura,
      () => {
        g.locked = true;
        openCurveDigital(() => {
          g.locked = false;
          ui.say(
            A().nuit.openCurveDigital,
            () => {
              g.api.clue('azChute');
              g.api.clue('azl19');
              g.save();
            },
          );
        });
      },
    );
  }, 1300);
}

/** Ce que disent les colons, cette nuit-là. */
const LOST: Record<string, string[]> = {
  get jossQuai() { return A().nuit.jossQuai; },
  get nora() { return A().nuit.nora; },
  get tom() { return A().nuit.tom; },
  get ilda() { return A().nuit.ilda; },
  get passant1() { return A().nuit.passant1; },
  get passant2() { return A().nuit.passant2; },
  get passant3b() { return A().nuit.passant3b; },
  get passant4() { return A().nuit.passant4; },
  get minaNuit() { return A().nuit.minaNuit; },
};

export function lostLines(g: Game, id: string): boolean {
  if (!g.flags.has('oubli') || g.flags.has('aube')) return false;
  const lines = LOST[id];
  if (!lines) return false;
  ui.say(lines, () => g.api.clue('azOubli'));
  return true;
}

/** À l'atelier : Betti a fini le corps… et elle oublie. Elle nous suit, le corps dans les bras. */
export function bettiNight(g: Game) {
  ui.say(
    A().nuit.bettiNight,
    () => {
      g.flags.add('bettiJoins');
      g.flags.add('bettiFollow');
      g.api.clue('azl19b');
      placeFollower(g);
      g.save();
    },
  );
}

// ---------- Betti qui nous suit, une case derrière, d'une carte à l'autre ----------
const follow = new WeakMap<Game, { x: number; y: number; px: number; py: number; dir: string; last: string; map: string }>();
const DIRS: Record<string, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export function placeFollower(g: Game) {
  const [dx, dy] = DIRS[g.dir] ?? [0, 1];
  let x = g.x - dx, y = g.y - dy;
  if (g.blocked(x, y)) [x, y] = [g.x, g.y];
  follow.set(g, { x, y, px: x * 16, py: y * 16, dir: g.dir, last: `${g.x},${g.y}`, map: g.map.id });
}

/** Qui nous suit : Betti (avec le chien de métal), ou la maîtresse, la nuit du second chargement. */
export const followWho = (g: Game) => (g.flags.has('bettiFollow') ? 'betti' : g.flags.has('profFollow') ? 'prof' : null);

export function updateFollower(g: Game, dt: number) {
  if (!followWho(g)) return;
  let f = follow.get(g);
  if (!f || f.map !== g.map.id) {
    placeFollower(g);
    f = follow.get(g)!;
  }
  const here = `${g.x},${g.y}`;
  if (here !== f.last) {
    // le héros a changé de case : Betti prend celle qu'il vient de quitter
    const [lx, ly] = f.last.split(',').map(Number);
    if (Math.abs(lx - g.x) + Math.abs(ly - g.y) === 1) {
      f.dir = lx < f.x ? 'left' : lx > f.x ? 'right' : ly < f.y ? 'up' : 'down';
      f.x = lx;
      f.y = ly;
    } else placeFollower(g);
    f.last = here;
  }
  const k = Math.min(1, dt * 7);
  f.px += (f.x * 16 - f.px) * k;
  f.py += (f.y * 16 - f.py) * k;
}

export function followerAt(g: Game, x: number, y: number) {
  const f = follow.get(g);
  return !!f && !!followWho(g) && f.map === g.map.id && f.x === x && f.y === y;
}

export function drawFollower(g: Game, c: CanvasRenderingContext2D, ox: number, oy: number, looks: Record<string, PersonLook>) {
  const f = follow.get(g);
  const who = followWho(g);
  if (!f || !who || f.map !== g.map.id) return;
  const look = looks[who];
  const moving = Math.abs(f.px - f.x * 16) + Math.abs(f.py - f.y * 16) > 1;
  const frame = moving ? (Math.floor(g.time * 7) % 2 ? 1 : 2) : 0;
  c.drawImage(person(look, f.dir as Dir, frame), Math.round(f.px - ox), Math.round(f.py - oy) - 3);
  // le chien de métal, dans ses bras (jusqu'à ce que Pixel s'y éveille)
  if (who === 'betti' && !g.flags.has('pixel2')) c.drawImage(dogSprite(f.dir === 'left' ? 'left' : 'right', { pose: 'lie', off: true }), Math.round(f.px - ox) + (f.dir === 'left' ? -5 : 5), Math.round(f.py - oy) + 1);
}

/** Ce que dit Betti en chemin : elle s'efface, pas à pas. */
export function bettiTalk(g: Game) {
  if (followWho(g) === 'prof') return ui.say(A().nuit.bettiTalk);
  const lines: Record<string, string[]> = {
    serveurs: A().nuit.serveurs,
    ville: A().nuit.ville,
    chemin: A().nuit.chemin,
    cuves: A().nuit.cuves,
    centre: A().nuit.centre,
  };
  ui.say(lines[g.map.id] ?? A().nuit.bettiTalk_2);
}

/** Dans la salle des serveurs, sans le nouveau corps : les données attendent. */
export function serverWaiting(g: Game) {
  ui.say(A().nuit.serverWaiting);
}

/** Au terminal des serveurs : Betti pose le chien de métal ; le transfert se fait, Pixel s'éveille. */
export function wakePixel2(g: Game) {
  const ach = (readLegacy().vesper?.data?.achievements as string[] | undefined) ?? [];
  const f = follow.get(g);
  // il s'éveille aux pieds de Betti, sur une case libre à côté d'elle (pas sous elle)
  const fx = f && f.map === g.map.id ? f.x : g.x, fy = f && f.map === g.map.id ? f.y : g.y;
  const spots: [number, number][] = [[fx - 1, fy], [fx + 1, fy], [fx, fy + 1], [g.x - 1, g.y], [g.x + 1, g.y], [g.x, g.y + 1]];
  const [bx, by] = spots.find(([x, y]) => g.pixelFree(x, y) && !(x === fx && y === fy)) ?? [g.x + 1, g.y];
  ui.say(
    A().nuit.fx,
    () => {
      // il s'éveille maintenant, sous nos yeux : le texte suit
      g.flags.add('pixel2');
      g.flags.add('pixelOn');
      g.pixel = { x: bx, y: by, dir: 'left', moving: null };
      sfx.success();
      g.save();
      g.locked = true;
      window.setTimeout(() => {
        g.locked = false;
        ui.say(
          [
            A().nuit.fx_2,
            ach.includes('nut10') ? A().nuit.fx_3 : A().nuit.fx_4,
            A().nuit.fx_5,
            A().nuit.fx_6,
            A().nuit.fx_7,
          ],
          () => {
            g.api.clue('azPixel2');
            g.api.clue('azl20');
            g.save();
          },
        );
      }, 1100);
    },
  );
}

/** Dans la salle de culture : le second chargement de Betti, son dessin pour ancre. */
export function rechargeBetti(g: Game) {
  ui.say(
    A().nuit.rechargeBetti,
    () => {
      g.locked = true;
      projectMemory(5, () => {
        g.locked = false;
        ui.say(
          A().nuit.projectMemory,
          () => {
            g.flags.add('bettiRestored');
            g.flags.delete('bettiFollow');
            g.api.clue('azBettiRetour');
            g.save();
            startGlobal(g);
          },
        );
      });
    },
  );
}
