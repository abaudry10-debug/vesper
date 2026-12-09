// La fin du chapitre 1 : la capsule 07, l'amorce, la séquence finale.
// Isolée ici pour que la démo (build:demo) la remplace par ending.demo.ts : elle n'est pas dans ses fichiers.
import { playTheme, sfx } from '../../engine/audio.js';
import type { ChapterHooks } from '../../engine/chapter.js';
import type { Game } from '../../engine/game.js';
import { releaseAll } from '../../engine/input.js';
import { T, dogAsleep } from '../../engine/sprites.js';
import * as ui from '../../engine/ui.js';
import { charAt } from '../../engine/world.js';
import { FINALE, RADIO_FREQ, SCRIPTS, SIGNAL_KEY } from './story.js';
import { L } from './lang/index.js';


/** État de la séquence finale, propre à chaque partie. */
interface EndState {
  seq: { stage: 'unplug' | 'walk' | 'prime' | 'enter' | 'glow'; t: number; path: [number, number][] } | null;
  podGlow: number;
}
const states = new WeakMap<Game, EndState>();
function st(g: Game): EndState {
  let s = states.get(g);
  if (!s) states.set(g, (s = { seq: null, podGlow: 0 }));
  return s;
}

// ---------- le transporteur (capsule 07) ----------
export function podInteract(g: Game) {
  const f = g.flags;
  if (!f.has('heliosOn')) return ui.say(L().podOff);
  if (!f.has('podAssembled')) {
    const parts: [string, string][] = [['matrice', L().partMatrice], ['noyau', L().partNoyau], ['antenne', L().partAntenne]];
    const missing = parts.filter(([id]) => !g.items.has(id)).map(([, name]) => name);
    if (missing.length) return ui.say([L().podMissing, `${missing.join(', ')}.`]);
    ui.say(
      L().podAssemble,
      () => {
        for (const id of ['matrice', 'noyau', 'antenne']) g.items.delete(id);
        f.add('podAssembled');
        sfx.success();
        g.save();
      },
    );
    return;
  }
  if (!f.has('podTuned')) {
    if (!g.items.has('capteur')) return ui.say(L().tuneNoReceiver);
    ui.say(L().tuneAsk, () => {
      releaseAll();
      ui.openKeypad(
        L().tuneTitle,
        (code) => {
          if (code !== String(Math.round(RADIO_FREQ * 10)).padStart(3, '0')) {
            sfx.wrong();
            return ui.say(L().tuneWrong);
          }
          f.add('podTuned');
          sfx.success();
          g.save();
          ui.say(L().tuneOk);
        },
        L().tuneKeypadSub,
        3,
        1,
      );
    });
    return;
  }
  if (!f.has('podKeyed')) {
    ui.say(L().keyAsk, () =>
      ui.openKeypad(
        L().keyKeypadTitle,
        (code) => {
          if (code !== SIGNAL_KEY) {
            sfx.wrong();
            return ui.say(L().keyWrong);
          }
          f.add('podKeyed');
          f.add('podNeedsPrime');
          sfx.success();
          g.save();
          ui.say(L().keyOk);
        },
        L().keyKeypadSub,
      ),
    );
    return;
  }
  const lines = f.has('primeHint')
    ? L().primeAsk
    : L().primeAskFirst;
  f.add('primeHint');
  ui.say(lines, () => pixelWaitAtPod(g));
}

/** Pixel s'assoit tout près, au pied de la capsule, et attend. */
function pixelWaitAtPod(g: Game) {
  const p = g.pixel;
  if (!p) return;
  const pod = g.map.objects.find((o) => o.id === 'capsule07');
  const spots: [number, number][] = [[g.x + 1, g.y], [g.x - 1, g.y], [g.x, g.y + 1], [g.x + 1, g.y + 1], [g.x - 1, g.y + 1]];
  if (pod) spots.sort((a, b) => Math.abs(a[0] - pod.x) + Math.abs(a[1] - pod.y) - (Math.abs(b[0] - pod.x) + Math.abs(b[1] - pod.y)));
  for (const s of spots) {
    if (s[0] === p.x && s[1] === p.y) {
      g.pixelMode = 'stay';
      g.facePixelToHero();
      return;
    }
    if (!g.pixelFree(s[0], s[1])) continue;
    const path = g.pixelPath([p.x, p.y], s, false, 8);
    if (!path) continue;
    g.pixelMode = 'stay';
    g.walkPixel(path, 3.2);
    return;
  }
  g.pixelMode = 'stay';
  g.facePixelToHero();
}

/** La dernière décision : débrancher la batterie de Pixel… ou une dernière balade. */
export function askPrime(g: Game) {
  ui.confirm(
    L().askPrime,
    () => finale(g),
    () => {
      g.count('lastWalk');
      g.pixelMode = 'follow';
      sfx.pixelHappy();
      const hx = g.pixel!.x * T + 8, hy = g.pixel!.y * T + 2;
      for (let i = 0; i < 2; i++) g.fx.push({ kind: 'heart', x: hx - 2 + i * 4, y: hy, vx: (i - 0.5) * 4, vy: -14, life: 1.3, max: 1.3 });
      ui.say(L().stayWalk);
    },
    L().primeChoices,
  );
}

export function finale(g: Game) {
  g.locked = true;
  releaseAll();
  g.heroCrouch = 999;
  ui.say(
    L().primeUnplug,
    () => {
      g.flags.delete('pixelOn');
      g.flags.add('pixelSleep');
      g.pixel = null;
      playTheme('none');
      sfx.key();
      g.pop = { kind: 'item', id: 'battery', t: 0 };
      g.heroCrouch = 1;
      // le chemin jusqu'au pied de la capsule
      const pod = g.map.objects.find((o) => o.id === 'capsule07');
      const front: [number, number] = pod ? [pod.x, pod.y + 1] : [g.x, g.y];
      const path = g.x === front[0] && g.y === front[1] ? [] : g.pixelPath([g.x, g.y], front, true, 20) ?? [];
      st(g).seq = { stage: 'unplug', t: 0, path };
    },
  );
}

function endStep(g: Game, to: [number, number], dur: number) {
  g.dir = to[0] > g.x ? 'right' : to[0] < g.x ? 'left' : to[1] > g.y ? 'down' : 'up';
  g.drag = { fx: g.x, fy: g.y, t: 0, dur };
  g.x = to[0];
  g.y = to[1];
  sfx.step();
}

export function updateEnding(g: Game, dt: number) {
  const e = st(g).seq!;
  e.t += dt;
  if (g.drag) {
    g.drag.t += dt / g.drag.dur;
    if (g.drag.t >= 1) g.drag = null;
  }
  if (e.stage !== 'unplug' && e.stage !== 'walk') st(g).podGlow = Math.min(1, st(g).podGlow + dt * 0.6);
  if (e.stage === 'unplug' && e.t > 1.4) {
    e.stage = 'walk';
    e.t = 0;
  }
  if (e.stage === 'walk' && !g.drag) {
    const next = e.path.shift();
    if (next) return endStep(g, next, 0.32);
    // devant la capsule : on y glisse la batterie
    e.stage = 'prime';
    e.t = 0;
    g.dir = 'up';
    g.heroCrouch = 1.2;
    sfx.door();
    ui.say(L().primeInsert, () => {
      // le héros entre dans la capsule
      const pod = g.map.objects.find((o) => o.id === 'capsule07');
      e.stage = 'enter';
      e.t = 0;
      if (pod) endStep(g, [pod.x, pod.y], 1.1);
    });
    return;
  }
  if (e.stage === 'enter') {
    g.heroAlpha = Math.max(0, 1 - e.t / 1.1);
    if (e.t >= 1.1) {
      g.heroAlpha = 0;
      e.stage = 'glow';
      e.t = 0;
      sfx.success();
    }
  }
  if (e.stage === 'glow' && e.t > 1.8) {
    st(g).seq = null;
    ui.say([L().podLieDown, ...FINALE()], async () => {
      await ui.playFinale(dogAsleep(), () => { g.blackout = true; });
      g.locked = false;
      g.recordLegacy();
      g.onFinished();
    });
  }
}

/** La séquence finale est en cours (le héros marche seul vers la capsule…). */
export const endSeq = (g: Game) => st(g).seq;
/** La lueur de la capsule 07, de 0 à 1. */
export const podGlow = (g: Game) => st(g).podGlow;
