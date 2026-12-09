// Le code propre au chapitre Vesper : la capsule 07 et la fin, la Sonde Lumen,
// le récepteur radio, la cabane de Betti, les vagues de chaleur scénarisées.
// Le moteur l'appelle à travers les crochets (hooks) du chapitre.
import { playTheme, sfx } from '../../engine/audio.js';
import type { ChapterHooks } from '../../engine/chapter.js';
import type { Game } from '../../engine/game.js';
import { releaseAll } from '../../engine/input.js';
import { T, dogAsleep } from '../../engine/sprites.js';
import * as ui from '../../engine/ui.js';
import { charAt } from '../../engine/world.js';
import { RADIO_FREQ, SCRIPTS, SIGNAL_KEY } from './story.js';
import { L } from './lang/index.js';
import { askPrime, endSeq, podGlow, podInteract, updateEnding } from './ending.js';
export { finale } from './ending.js';

export function onSignal(g: Game) {
  if (g.flags.has('signalFound')) return;
  g.flags.add('signalFound');
  sfx.success();
  ui.say(
    L().signalFound,
    () => g.addClue('mis7'),
  );
  g.save();
}

/** Près de l'endroit indiqué par le journal de Betti : sous le potager, à deux pas à droite du grand arbre. */
function nearCabin(g: Game) {
  const hatch = g.map.objects.find((o) => o.id === 'cabinHatch');
  return (
    !!hatch &&
    g.flags.has('readLeaDiary') &&
    !g.flags.has('knowsCabin') &&
    Math.max(Math.abs(g.x - hatch.x), Math.abs(g.y - hatch.y)) <= 1
  );
}

// ---------- Sonde Lumen ----------
function nearestSource(g: Game): { d: number } | null {
  let best: number | null = null;
  for (const e of g.map.energy ?? []) {
    if (g.flags.has(e.goneWhen)) continue;
    const d = Math.max(Math.abs(e.x - g.x), Math.abs(e.y - g.y));
    if (best === null || d < best) best = d;
  }
  return best === null ? null : { d: best };
}

function updateDetector(g: Game, dt: number) {
  const on = g.flags.has('sondeOn') && !g.blackout;
  let level = 0;
  if (on) {
    const src = nearestSource(g);
    if (src) level = src.d <= 1 ? 3 : src.d <= 4 ? 2 : src.d <= 10 ? 1 : 0;
    g.beepTimer -= dt;
    const every = [0, 1.4, 0.6, 0.22][level];
    if (level > 0 && g.beepTimer <= 0) {
      sfx.key();
      g.beepTimer = every;
    }
  }
  ui.setDetector(on, level);
}

// ---------- les crochets branchés sur le moteur ----------
export const hooks: ChapterHooks = {
  beforeInteract(g, obj, fx, fy) {
    if (obj?.id === 'capsule07' && g.flags.has('plansRead')) {
      podInteract(g);
      return true;
    }
    const p = g.pixel;
    if (p && p.x === fx && p.y === fy && g.pixelMode === 'stay' && g.flags.has('podNeedsPrime') && g.map.id === 'lab') {
      askPrime(g);
      return true;
    }
    if (p && p.x === fx && p.y === fy && !p.walk && !obj) return false; // la caresse passe avant
    if (nearCabin(g) && (!obj || obj.id === 'cabinHatch')) {
      ui.say(L().cabinNear);
      return true;
    }
    return false;
  },

  describeTile(g, ch) {
    if (ch === '~') ui.say(L().tileWater);
    else if (ch === 'C') ui.say(L().tileCar);
    else if (ch === 'T') ui.say(L().tileTree);
    else if (ch === 'P') ui.say(L().tilePanel);
    else if (ch === 'v') ui.say(L().tilePlants);
    else if (ch === 'N' && g.map.id === 'vesper') SCRIPTS.shuttle?.(g.api);
    else if (ch === 'N' && g.map.id === 'quartier') ui.say(L().tileBigTree);
    else if (ch === 'N') ui.say(L().tileSolarTower);
  },

  useItem(g, id) {
    if (id === 'sonde') {
      if (g.flags.has('sondeOn')) {
        g.flags.delete('sondeOn');
        ui.toast(L().sondeOff);
      } else if (g.flags.has('batteryFound')) {
        // la seule source qu'elle cherchait est trouvée : elle ne capte plus rien
        ui.say(L().sondeEmpty);
        return true;
      } else {
        g.flags.add('sondeOn');
        ui.toast(L().sondeOn);
      }
      sfx.select();
      g.save();
      return true;
    }
    if (id === 'capteur') {
      if (g.map.id === 'sommet') {
        releaseAll();
        ui.openRadio(RADIO_FREQ, () => onSignal(g));
      } else if (g.map.dark) ui.say(L().radioUnderground);
      else if (g.map.id === 'colline') ui.say(L().radioHill);
      else ui.say(L().radioLow);
      return true;
    }
    if (id === 'battery') {
      const target = g.map.objects.find(
        (o) => o.id === 'pixelOff' && !g.flags.has('pixelOn') && Math.max(Math.abs(o.x - g.x), Math.abs(o.y - g.y)) <= 1,
      );
      if (!target) {
        ui.say(L().batteryNoTarget);
        return true;
      }
      ui.say(
        L().batteryPixel,
        () => {
          g.items.delete('battery');
          g.flags.add('pixelOn');
          g.pixel = { x: target.x, y: target.y, dir: 'down', moving: null };
          sfx.success();
          g.refreshQuestions(false);
          g.save();
          // s'il y a déjà ses cartes mémoire dans le sac, Pixel les réclame tout de suite, l'une après l'autre
          const held = [1, 2, 3, 4, 5, 6].filter((n) => g.items.has(`memo${n}`)).length;
          if (held) {
            ui.say([held > 1 ? L().pixelSniffMany : L().pixelSniffOne], () => g.plugAllMemories());
          }
        },
      );
      return true;
    }
    return false;
  },

  dig(g) {
    if (g.map.id === 'quartier' && !g.flags.has('memo2Found') && Math.max(Math.abs(g.x - 9), Math.abs(g.y - 9)) <= 1) {
      ui.say(L().digMailbox, () => {
        g.flags.add('memo2Found');
        g.api.item('memo2');
        g.save();
      });
      return;
    }
    if (nearCabin(g)) {
      ui.say(L().digCabin, () => {
        sfx.door();
        g.flags.add('knowsCabin');
        g.save();
      });
      return;
    }
    const ch = charAt(g.map, g.x, g.y);
    if (ch !== 'S') return ui.say(L().digHard);
    const key = `dug:${g.map.id}:${g.x},${g.y}`;
    if (g.flags.has(key)) return ui.say(L().digAgain);
    g.flags.add(key);
    sfx.page();
    const src = nearestSource(g);
    const found = src && src.d <= 1 && g.flags.has('sondeOn') && g.flags.has('knowsBattery');
    if (found) {
      ui.say(L().digBattery, () => {
        g.flags.add('batteryFound');
        g.api.item('battery');
        g.flags.delete('sondeOn'); // sa mission est accomplie
        ui.toast(L().sondeOff);
        g.save();
      });
    } else {
      ui.say([L().digNothing, g.flags.has('sondeOn') ? L().digNothingSonde : L().digNothingBlind]);
      g.save();
    }
  },

  onEnterMap(g, mapId) {
    const f = g.flags;
    if (mapId === 'vesper' && f.has('pondDry') && !f.has('pondSeen')) {
      f.add('pondSeen');
      ui.say(L().pondDry);
    }
    if (mapId === 'maisonLea' && g.pixel && !f.has('pixelHome')) {
      f.add('pixelHome');
      sfx.pixelHappy();
      ui.say(L().pixelBasketHome);
    }
    if (mapId === 'vesper' && !f.has('firstOutside')) {
      f.add('firstOutside');
      ui.say(L().firstOutside);
    }
  },

  /** Avant le reste de la mise à jour : la Sonde. */
  update(g, dt) {
    updateDetector(g, dt);
  },

  /** Dans la mise à jour de Pixel et des effets : la séquence finale. */
  updateLate(g, dt) {
    if (endSeq(g)) updateEnding(g, dt);
  },

  heroWalking(g) {
    const seq = endSeq(g);
    return !!seq && !!g.drag && seq.stage === 'walk';
  },

  renderTile(g, c, _name, x, y, sx, sy) {
    const glow = podGlow(g);
    if (glow > 0 && x === 2 && y === 2 && g.map.id === 'lab') {
      // la capsule 07 s'illumine : la vitre devient lumière, une lueur bleue au sol
      const a = glow * (0.55 + 0.25 * Math.sin(g.time * 6));
      c.fillStyle = `rgba(94,240,255,${a})`;
      c.fillRect(sx + 4, sy + 3, 8, 9);
      c.fillStyle = `rgba(200,250,255,${a * 0.8})`;
      c.fillRect(sx + 5, sy + 4, 2, 7);
      c.fillStyle = `rgba(94,240,255,${glow * 0.18})`;
      c.fillRect(sx - 6, sy + 14, 28, 10);
    }
  },

  heatTrigger(g, dt) {
    const f = g.flags;
    if (g.map.id === 'vesper' && f.has('firstOutside') && !f.has('wave1Done') && g.outdoorSteps >= 6) return { kind: 'wave1', strength: 0.55 };
    if (f.has('pixelOn') && !f.has('wave2Done') && g.outdoorTime > 6) return { kind: 'wave2', strength: 0.8 };
    if (f.has('readLeaDiary') && f.has('wave2Done') && !f.has('wave3Done') && g.outdoorTime > 6) return { kind: 'wave3', strength: 0.85 };
    if (f.has('heliosOn')) {
      g.cycleTimer -= dt;
      if (g.cycleTimer <= 0) {
        g.cycleTimer = 180 + Math.random() * 60;
        return { kind: 'cycle', strength: 1 };
      }
    }
    return null;
  },

  onHeatEnd(g, kind) {
    if (kind === 'wave1' || kind === 'wave2' || kind === 'wave3') g.flags.add(`${kind}Done`);
    if (kind === 'wave2') {
      g.flags.add('pondDry');
      if (g.map.id === 'vesper' && g.map.outdoor) {
        g.flags.add('pondSeen');
        ui.say(L().pondDryWave);
      }
    }
  },

  /** Pixel est chez lui : près de la maison de Betti, ou dedans. */
  isPixelHome(g) {
    const p = g.pixel;
    if (!p) return false;
    return g.map.id === 'maisonLea' || (g.map.id === 'quartier' && Math.abs(p.x - 6) <= 4 && Math.abs(p.y - 7) <= 4);
  },
};
