// Le jour 4, le matin : la grande marée. Les deux lunes s'alignent, le bulletin annonce une journée calme.
// Le joueur rebranche la sirène (la pince de Tom, un câble de Betti) ; la ville évacue ; à 9 h la vague passe
// par-dessus la passerelle. Joss est resté sur l'îlot, sa barque dérive : on la rattrape avec la canne,
// on attend l'étale (10 h), et on rame jusqu'à lui.
import { A } from './lang/index.js';
import type { Game } from '../../engine/game.js';
import { setHeatSound, sfx } from '../../engine/audio.js';
import { T } from '../../engine/sprites.js';
import * as ui from '../../engine/ui.js';
import { day, hour, setHour } from './time.js';
import { timePass } from './timepass.js';

export const ETALE = 10;

let wave: { t0: number } | null = null;

/** Le câble, utilisé depuis le sac face à la sirène. */
export function useCable(g: Game): boolean {
  const [fx, fy] = g.facing();
  const sir = g.map.id === 'ville' && g.map.objects.find((o) => o.id === 'sirene');
  if (!sir || sir.x !== fx || sir.y !== fy) {
    ui.say(A().jour4.sir);
    return true;
  }
  if (!g.flags.has('jour4') || !g.flags.has('j4Moons')) {
    ui.say(A().jour4.sir_2);
    return true;
  }
  if (!g.items.has('pince')) {
    ui.say(A().jour4.sir_3);
    return true;
  }
  g.items.delete('cable');
  g.flags.add('sireneOn');
  sfx.clank();
  ui.say(A().jour4.sir_4, () => {
    setHeatSound(1, 0);
    ui.say(
      A().jour4.sir_5,
      () => {
        g.api.clue('azSirene');
        g.locked = true;
        timePass(hour(g), 9, A().jour4.sir_6, () => {
          g.locked = false;
          g.warp('ville', 17, 15, 'down');
          window.setTimeout(() => startWave(g), 900);
        }, () => setHour(g, 9));
      },
    );
  });
  return true;
}

function startWave(g: Game) {
  g.locked = true;
  ui.say(A().jour4.startWave, () => {
    g.locked = true;
    wave = { t0: performance.now() };
    setHeatSound(0.7, 1);
    window.setTimeout(() => setHeatSound(0.35, 0.3), 2600);
    window.setTimeout(() => {
      wave = null;
      g.flags.add('vague');
      setHeatSound(0, 0);
      g.locked = false;
      g.save();
      ui.say(
        A().jour4.startWave_2,
        () => {
          g.api.clue('azVague');
          g.save();
        },
      );
    }, 4200);
  });
}

/** La vague, et la barque de Joss qui dérive. */
export function drawJour4(g: Game, c: CanvasRenderingContext2D, ox: number, oy: number, w: number, h: number) {
  if (g.map.id !== 'ville' || day(g) < 4) return;
  if (wave) {
    const t = (performance.now() - wave.t0) / 1000;
    const ease = (k: number) => 1 - (1 - k) ** 3;
    const row = t < 1.4 ? 26 - 6 * ease(t / 1.4) : t < 2.2 ? 20 : t < 3.8 ? 20 + 2 * ((t - 2.2) / 1.6) : 22;
    const crest = row * T;
    const x0 = Math.max(0, Math.floor(ox / T)), x1 = Math.min(g.map.width - 1, Math.ceil((ox + w) / T));
    for (let ty = Math.floor(row); ty <= 26; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const ch = g.map.rows[ty]?.[tx];
        if (!ch || ch === '#' || ch === 'Y' || ch === 'A') continue;
        const top = Math.max(ty * T, crest);
        c.fillStyle = 'rgba(38,170,170,0.86)';
        c.fillRect(tx * T - ox, top - oy, T, (ty + 1) * T - top);
      }
    }
    // l'écume de la crête, et des embruns
    for (let x = 0; x < w; x += 2) {
      const yy = crest - oy + Math.round(Math.sin((x + ox) * 0.15 + t * 9) * 2);
      c.fillStyle = 'rgba(234,255,251,0.95)';
      c.fillRect(x, yy - 1, 2, 2);
      c.fillStyle = 'rgba(234,255,251,0.5)';
      c.fillRect(x, yy + 2, 2, 1);
    }
    if (t < 2.4) {
      for (let i = 0; i < 40; i++) {
        const sx = (i * 37 + Math.floor(t * 60)) % w, life = (t * 2 + i * 0.13) % 1;
        c.fillStyle = `rgba(234,255,251,${0.8 * (1 - life)})`;
        c.fillRect(sx, crest - oy - 2 - life * 14, 1, 1);
      }
    }
  }
  // la barque de Joss, à la dérive
  if (g.flags.has('vague') && !g.flags.has('barqueOk')) {
    const bx = (17 + Math.sin(g.time * 0.5) * 0.4) * T - ox, by = 28 * T + Math.sin(g.time * 1.4) * 1.5 - oy;
    drawBoat(c, Math.round(bx), Math.round(by));
    // l'amarre rompue qui traîne derrière
    c.fillStyle = '#d8c8a0';
    for (let i = 0; i < 6; i++) c.fillRect(Math.round(bx) - 2 - i * 2, Math.round(by) + 8 + Math.round(Math.sin(g.time * 3 + i)), 2, 1);
  }
}

export function drawBoat(c: CanvasRenderingContext2D, x: number, y: number) {
  c.fillStyle = 'rgba(0,40,50,0.35)';
  c.fillRect(x + 1, y + 11, 15, 2);
  c.fillStyle = '#553826'; c.fillRect(x, y + 5, 16, 6); c.fillRect(x + 2, y + 11, 12, 1);
  c.fillStyle = '#a8754a'; c.fillRect(x + 1, y + 5, 14, 4);
  c.fillStyle = '#c9955f'; c.fillRect(x + 1, y + 5, 14, 1);
  c.fillStyle = '#7a5034'; c.fillRect(x + 7, y + 6, 2, 3);
  c.fillStyle = '#c9955f'; c.fillRect(x + 3, y + 2, 1, 6); c.fillRect(x + 12, y + 3, 1, 5); // les rames
}

/** La barque, au ponton : on ne part qu'à l'étale. */
export function useBoat(g: Game) {
  if (g.flags.has('jossSaved')) {
    ui.say(A().jour4.useBoat);
    return;
  }
  if (hour(g) < ETALE) {
    ui.say(A().jour4.useBoat_2, () => g.api.clue('azl15'));
    return;
  }
  ui.say(A().jour4.useBoat_3, () => {
    g.flags.add('enBarque');
    g.flags.add('barqueOut');
    g.warp('ville', 16, 25, 'down');
    window.setTimeout(() => g.save(), 900);
  });
}

/** En barque : on n'avance que sur l'eau. */
export const boatBlocked = (g: Game, x: number, y: number): boolean | undefined =>
  g.map.id === 'ville' && g.flags.has('enBarque') ? g.map.rows[y]?.[x] !== '~' : undefined;

/** Joss, sur la rive sud de l'île : on l'aborde en barque. */
export function jossIlot(g: Game) {
  if (!g.flags.has('enBarque')) return ui.say(A().jour4.jossIlot);
  ui.say(
    A().jour4.jossIlot_2,
    () => {
      g.flags.add('jossAboard');
      g.flags.add('jossLeft');
      g.save();
    },
  );
}

/** Accoster : au ponton de la ville (avec Joss), ou au petit ponton de l'île. */
export function dock(g: Game, fx: number, fy: number): boolean {
  if (!g.flags.has('enBarque')) return false;
  const ch = g.map.rows[fy]?.[fx];
  if (ch === 'j') {
    ui.say([g.flags.has('jossAboard') ? A().jour4.ch : A().jour4.ch_2]);
    return true;
  }
  if (ch !== '=') return false;
  if (!g.flags.has('jossAboard')) {
    ui.say(A().jour4.ch_3);
    return true;
  }
  g.flags.delete('enBarque');
  g.flags.delete('barqueOut');
  g.flags.delete('jossAboard'); // Joss descend : il n'est plus dans la barque
  const first = !g.flags.has('jossSaved');
  g.flags.add('jossSaved');
  if (first) g.flags.add('j4Quai'); // tout le monde attend sur la passerelle, jusqu'à l'aveu
  g.warp('ville', fx, fy, 'up');
  if (!first) return true;
  window.setTimeout(() => {
    ui.say(
      A().jour4.first,
      () => {
        g.api.clue('azJoss4');
        g.flags.add('j4Oskar');
        g.api.clue('azl16');
        g.save();
      },
    );
  }, 1300);
  return true;
}

/** La barque sous le héros (avec Joss à l'arrière), puis son bord avant, par-dessus ses jambes. */
export function drawBoatUnder(g: Game, c: CanvasRenderingContext2D, ox: number, oy: number, drawJoss: (x: number, y: number) => void) {
  if (!g.flags.has('enBarque') || g.map.id !== 'ville') return;
  const [hx, hy] = g.heroPixel();
  const rock = Math.round(Math.sin(g.time * 2.2) * 1);
  const x = Math.round(hx - ox) - 4, y = Math.round(hy - oy) + 3 + rock;
  c.fillStyle = 'rgba(0,40,50,0.35)'; c.fillRect(x + 1, y + 13, 22, 3);
  c.fillStyle = '#553826'; c.fillRect(x, y + 5, 24, 9);
  c.fillStyle = '#7a5034'; c.fillRect(x + 2, y + 6, 20, 6);
  if (g.flags.has('jossAboard')) drawJoss(x - 6, y - 4);
}
export function drawBoatOver(g: Game, c: CanvasRenderingContext2D, ox: number, oy: number) {
  if (!g.flags.has('enBarque') || g.map.id !== 'ville') return;
  const [hx, hy] = g.heroPixel();
  const rock = Math.round(Math.sin(g.time * 2.2) * 1);
  const x = Math.round(hx - ox) - 4, y = Math.round(hy - oy) + 3 + rock;
  c.fillStyle = '#a8754a'; c.fillRect(x, y + 9, 24, 4);
  c.fillStyle = '#c9955f'; c.fillRect(x, y + 9, 24, 1);
  c.fillStyle = '#553826'; c.fillRect(x + 1, y + 13, 22, 1);
  // les rames, qui battent l'eau quand on avance
  const row = g.moving ? Math.round(Math.sin(g.time * 10) * 2) : 0;
  c.fillStyle = '#c9955f';
  c.fillRect(x - 3, y + 10 + row, 4, 1);
  c.fillRect(x + 23, y + 10 - row, 4, 1);
  // le sillage
  if (g.moving) {
    c.fillStyle = 'rgba(234,255,251,0.6)';
    c.fillRect(x + 2, y + 15, 3, 1);
    c.fillRect(x + 19, y + 15, 3, 1);
  }
}

// ---------- le jour 4, l'après-midi : la vérité sur PX-07 ----------

/** Au centre des pilotes : Oskar met la commandante face à « AU-01 ». */
export function confession(g: Game) {
  g.flags.delete('j4Quai');
  g.locked = true;
  window.setTimeout(() => {
    g.locked = false;
    ui.say(
      A().jour4.confession,
      () => {
        g.flags.add('j4Confession');
        g.api.clue('azAveu');
        g.api.clue('azl17');
        g.save();
      },
    );
  }, 700);
}

/** À l'atelier : les plans de la mère de Betti. Puis le soir, et le plan pour Vesper. */
export function plans(g: Game, sawMemo6: boolean) {
  ui.say(
    [
      A().jour4.plans,
      A().jour4.plans_2,
      A().jour4.plans_3,
      A().jour4.plans_4,
      A().jour4.plans_5,
      A().jour4.plans_6,
      ...(sawMemo6
        ? A().jour4.plans_7
        : A().jour4.plans_8),
      A().jour4.plans_9,
      A().jour4.plans_10,
    ],
    () => {
      g.flags.add('j4Plans');
      g.api.clue('azPlans');
      g.save();
      // pas de nuit : on part tout de suite, la liaison ne reste pas ouverte
      g.flags.add('j4Soir');
      window.setTimeout(() => {
        ui.say(
          A().jour4.plans_11,
          () => {
            g.flags.add('j4Plan');
            g.api.clue('azR7');
            g.api.clue('azl18');
            g.save();
          },
        );
      }, 500);
    },
  );
}
