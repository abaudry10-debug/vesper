// Histoire — étape 1 : indices du journal, questions, objets et scripts d'interaction.
// Pour ajouter du contenu : une entrée dans CLUES, puis un script qui appelle api.clue().

import type { Achievement, Api, ArchiveFolder, Clue, ItemDef, Question, Script, ThreadId } from '../../engine/content.js';
export type { Api, ArchiveFolder } from '../../engine/content.js';
import { localized } from '../../engine/i18n.js';
import { S, V } from './lang/index.js';

type Texts = ReturnType<typeof V>;
/** Un indice dont le titre et le texte suivent la langue. */
const clue = (id: keyof Texts['clues'], thread: ThreadId, doneWhen?: string): Clue =>
  localized({ id, thread, ...(doneWhen ? { doneWhen } : {}) }, () => V().clues[id]);
/** Une question du journal dont l'énoncé et la réponse suivent la langue. */
const question = (q: Omit<Question, 'ask' | 'answer'>): Question =>
  localized(q, () => (V().questions as Record<string, { ask: string; answer: string }>)[q.id]);
/** Un objet du sac dont le nom et la description suivent la langue. */
const item = (id: keyof Texts['items'], usable = false): ItemDef => localized(usable ? { usable } : {}, () => V().items[id]);


const ICONS: Record<keyof Texts['threads'], string> = { self: '◉', capsules: '▣', heat: '☀', missions: '▲', lea: '✿', pixel: '◉', leads: '★' };
export const THREADS: { id: ThreadId; title: string; icon: string }[] = (Object.keys(ICONS) as (keyof Texts['threads'])[]).map((id) =>
  localized({ id, icon: ICONS[id] }, () => ({ title: V().threads[id] })),
);


export const CLUES: Clue[] = [
  // Qui suis-je ?
  clue('self1', 'self'),
  clue('self2', 'self'),
  clue('self3', 'self'),
  // Les capsules
  clue('cap1', 'capsules'),
  clue('cap2', 'capsules'),
  clue('cap3', 'capsules'),
  clue('cap4', 'capsules'),
  clue('cap5', 'capsules'),
  // Le ciel brûlant
  clue('heat1', 'heat'),
  clue('heat2', 'heat'),
  clue('heat3', 'heat'),
  clue('heat4', 'heat'),
  // Où sont-ils partis ?
  clue('mis1', 'missions'),
  clue('mis2', 'missions'),
  clue('mis3', 'missions'),
  clue('mis4', 'missions'),
  clue('mis5', 'missions'),
  // Pistes à suivre
  clue('lead1', 'leads', 'sonde'),
  clue('lead2', 'leads', 'batteryFound'),
  clue('lead3', 'leads', 'pixelOn'),
  clue('lead4', 'leads', 'capteur'),
  // Étape 2 — Betti
  clue('lea1', 'lea'),
  clue('lea2', 'lea'),
  clue('lea3', 'lea'),
  // Étape 2 — métro et colline
  clue('cap6', 'capsules'),
  clue('cap7', 'capsules'),
  clue('heat5', 'heat'),
  clue('mis6', 'missions'),
  clue('mis7', 'missions'),
  // Étape 3
  clue('heat6', 'heat'),
  clue('heat7', 'heat'),
  clue('mis8', 'missions'),
  clue('cap10', 'capsules'),
  clue('cap11', 'capsules'),
  clue('cap12', 'capsules'),
  clue('cap13', 'capsules'),
  clue('mis10', 'missions'),
  clue('mis11', 'missions'),
  clue('lead7', 'leads', 'archUnlock_plans'),
  clue('leadBoite', 'leads', 'memo2Found'),
  clue('memo1', 'pixel'),
  clue('memo2', 'pixel'),
  clue('memo3', 'pixel'),
  clue('memo4', 'pixel'),
  clue('memo5', 'pixel'),
  clue('memo6', 'pixel'),
  clue('mis9', 'missions'),
  clue('cap9', 'capsules'),
  clue('lead5', 'leads', 'heliosOn'),
  clue('lead6', 'leads', 'podAssembled'),
];

/** Questions du journal : elles s'ouvrent avec un indice et se résolvent plus tard. */

export const QUESTIONS: Question[] = [
  question({ id: 'q-heat', thread: 'heat', opensWith: ['heat1', 'heat2', 'heat3'], answeredBy: 'heat4' }),
  question({ id: 'q-first', thread: 'missions', opensWith: ['mis1', 'mis2'], answeredBy: 'researchOpen' }),
  question({ id: 'q-depart', thread: 'missions', opensWith: ['mis3', 'mis4'], answeredBy: 'mis5' }),
  question({ id: 'q-capsules', thread: 'capsules', opensWith: ['cap1', 'cap2'], answeredBy: 'cap5' }),
  question({ id: 'q-signal', thread: 'missions', opensWith: ['mis7'], answeredBy: 'codebookRead' }),
  question({ id: 'q-culture', thread: 'capsules', opensWith: ['cap10'], answeredBy: 'plansRead' }),
  question({ id: 'q-power', thread: 'leads', opensWith: ['lead5'], answeredBy: 'heliosOn' }),
  question({ id: 'q-cabin', thread: 'lea', opensWith: ['lea1'], answeredBy: 'hasLamp' }),
  question({ id: 'q-pixel', thread: 'leads', opensWith: ['lead3'], answeredBy: 'pixelOn' }),
];

export const ITEMS: Record<string, ItemDef> = {
  badge: item('badge'),
  sonde: item('sonde', true),
  pelle: item('pelle', true),
  battery: item('battery', true),
  combinaison: item('combinaison'),
  memo1: item('memo1', true),
  memo2: item('memo2', true),
  memo3: item('memo3', true),
  memo4: item('memo4', true),
  memo5: item('memo5', true),
  memo6: item('memo6', true),
  ecrou: item('ecrou', true),
  matrice: item('matrice'),
  lampe: item('lampe'),
  capteur: item('capteur', true),
  noyau: item('noyau'),
  antenne: item('antenne'),
};

export const SIGNAL_KEY = '4172';
type SwitchId = keyof Texts['switches'];
const SWITCH_IDS: SwitchId[] = ['turbine', 'pompe', 'regulateur', 'onduleur', 'ventilation']; // ordre d'affichage
const RESTART_IDS: SwitchId[] = ['regulateur', 'turbine', 'ventilation', 'onduleur', 'pompe']; // l'arrêt, à l'envers
/** Les noms des leviers, dans la langue courante (le tableau compare les noms affichés). */
export const SWITCHES = () => SWITCH_IDS.map((id) => V().switches[id]);
export const RESTART_ORDER = () => RESTART_IDS.map((id) => V().switches[id]);

export const FINALE = () => V().finale;

export const RADIO_FREQ = 47.2;

/** Mot de passe des archives du spatioport : le code de la mission qui n'a trouvé que de la glace (Ondine). */
export const ARCHIVE_CODE = '1530';

/** Dossiers de l'ordinateur du spatioport (noms, lignes et indices dans lang/). Le dossier d'Azura reste verrouillé. */
const folder = (id: keyof Texts['archives'], extra: Partial<ArchiveFolder> = {}): ArchiveFolder =>
  localized({ id, ...extra }, () => V().archives[id] as { name: string; lines: string[]; codeHint?: string });
export const ARCHIVES: ArchiveFolder[] = [
  folder('plans', { code: '1184' }),
  folder('heliade'),
  folder('kairos'),
  folder('ondine'),
  folder('azura', { locked: true }),
];

/** Succès facultatifs, affichés dans le journal. */
export const ACHIEVEMENTS: Achievement[] = [
  localized({ id: 'nut10', counter: 'nut', goal: 10 }, () => V().achievements.nut10) as Achievement,
];

export const MISSION_CODE = '2207';

export const INTRO = () => V().intro;

// ---------- scripts ----------


export const SCRIPTS: Record<string, Script> = {
  // ----- laboratoire -----
  capsule07: (api) =>
    api.say(S().capsule07, () =>
      api.clue('self1'),
    ),

  capsuleFrost: (api) =>
    api.say(S().capsuleFrost, () =>
      api.clue('cap2'),
    ),

  terminal: (api) =>
    api.say(S().terminal, () => api.clue('self2')),

  register: (api) =>
    api.say(S().register, () =>
      api.clue('cap1'),
    ),

  deadTerminal: (api) => api.say(S().deadTerminal),

  locker: (api) => {
    if (api.has('badge')) return api.say(S().lockerEmpty);
    api.say(
      S().locker,
      () => {
        api.set('badge');
        api.item('badge');
        api.clue('self3');
      },
    );
  },

  labDoor: (api) => {
    if (api.has('badge')) return api.say(S().labDoorOpen);
    api.say(S().labDoor);
  },

  labEntrance: (api) => api.say(S().labEntrance),

  // ----- ruines de Vesper -----
  signToQuartier: (api) => api.say(S().signToQuartier),
  signToCentrale: (api) => api.say(S().signToCentrale),
  signToVesper: (api) => api.say(S().signToVesper),
  signVesper: (api) => api.say(S().signVesper),

  thermometer: (api) =>
    api.say(S().thermometer, () => api.clue('heat1')),

  posterShade: (api) =>
    api.say(S().posterShade, () =>
      api.clue('heat2'),
    ),

  robot: (api) =>
    api.say(
      S().robot,
      () => api.clue('cap3'),
    ),

  missionPlaque: (api) =>
    api.say(
      S().missionPlaque,
      () => api.clue('mis1'),
    ),

  pixelOff: (api) => {
    if (api.hasItem('battery'))
      return api.say(S().pixelOff);
    api.say(
      S().pixelOff_2,
      () => api.clue('lead3'),
    );
  },

  noteLea: (api) =>
    api.say(S().noteLea),

  crate: (api) => api.say(S().crate),

  metro: (api) => {
    if (api.has('hasLamp')) return api.say(S().metro);
    api.say(S().metro_2);
  },

  spatioport: (api) => {
    if (api.has('heliosOn')) return api.say(S().spatioport);
    api.say(S().spatioport_2, () =>
      api.clue('mis3'),
    );
  },

  researchDoor: (api) => {
    if (api.has('researchOpen')) return api.say(S().researchDoor);
    api.say(S().researchDoor_2, () =>
      api.keypad(S().researchDoor_3, (code) => {
        if (code === MISSION_CODE) {
          api.sfx('success');
          api.say(S().researchDoor_4, () => api.set('researchOpen'));
        } else {
          api.sfx('wrong');
          api.say(S().researchDoor_5);
        }
      }),
    );
  },

  // ----- quartier des Tilleuls -----
  leaHouse: (api) => {
    if (api.has('leaOpen')) return api.say(S().leaHouse);
    if (!api.has('pixelOn'))
      return api.say(S().leaHouse_2);
    api.say(S().leaHouse_3, () =>
      api.ui('pixelFlap', () =>
        api.say(S().leaHouse_4, () => {
          api.sfx('door');
          api.set('leaOpen');
        }),
      ),
    );
  },

  leaMailbox: (api) =>
    api.has('memoHint') && !api.has('memo2Found')
      ? api.say(S().leaMailbox, () => api.clue('leadBoite'))
      : api.say(S().leaMailbox_2),

  motherJournal: (api) =>
    api.say(
      S().motherJournal,
      () => api.clue('mis2'),
    ),

  pilotHouse: (api) => api.say(S().pilotHouse),

  radioNotes: (api) =>
    api.say(
      S().radioNotes,
      () => api.clue('lead4'),
    ),

  radioHouse: (api) => api.say(S().radioHouse),

  ticket: (api) =>
    api.say(S().ticket, () => api.clue('mis4')),

  letter: (api) =>
    api.say(
      S().letter,
      () => api.clue('cap4'),
    ),

  garden: (api) =>
    api.say(S().garden, () => api.clue('heat3')),

  shed: (api) => {
    if (api.hasItem('pelle')) return api.say(S().shed);
    api.say(S().shed_2, () =>
      api.item('pelle'),
    );
  },

  thermometer2: (api) => api.say(S().thermometer2),

  tank: (api) =>
    api.say(S().tank),

  cabinHatch: (api) => {
    if (api.has('knowsCabin')) return api.say(S().cabinHatch);
    // la trappe se découvre à la pelle (voir Game.dig) ; avant, rien à voir ici
  },

  // ----- centre de recherche -----
  vitrine: (api) =>
    api.say(
      S().vitrine,
      () => {
        api.set('sondeHint');
        api.clue('lead1');
      },
    ),

  hallTerminal: (api) =>
    api.say(S().hallTerminal),

  lab2Desk: (api) => {
    if (api.hasItem('sonde')) return api.say(S().lab2Desk);
    if (!api.has('sondeHint')) return api.say(S().lab2Desk_2);
    api.say(S().lab2Desk_3, () => api.item('sonde'));
  },

  lab2Terminal: (api) =>
    api.say(
      S().lab2Terminal,
      () => {
        api.set('knowsBattery');
        api.clue('lead2');
      },
    ),

  archiveShelf: (api) =>
    api.say(S().archiveShelf, () =>
      api.set('sondeHint'),
    ),

  archiveTerminal: (api) =>
    api.say(
      S().archiveTerminal,
      () => api.clue('heat4'),
    ),

  archiveBook: (api) =>
    api.say(
      S().archiveBook,
      () => api.clue('mis5'),
    ),

  vent: (api) => {
    if (api.has('sealedOpen')) return api.say(S().vent);
    if (!api.has('pixelOn')) return api.say(S().vent_2);
    api.say(S().vent_3, () =>
      api.ui('pixelVent', () =>
        api.say(S().vent_4, () => {
          api.sfx('door');
          api.set('sealedOpen');
        }),
      ),
    );
  },

  sealedDoor: (api) => {
    if (api.has('sealedOpen')) return;
    api.say(S().sealedDoor);
  },

  pedestal: (api) => {
    if (api.hasItem('matrice')) return api.say(S().pedestal);
    api.say(
      S().pedestal_2,
      () => api.item('matrice'),
    );
  },

  varnNote: (api) =>
    api.say(
      S().varnNote,
      () => api.clue('cap5'),
    ),

  // ----- étape 2 : maison et cabane de Betti -----
  leaBed: (api) => api.say(S().leaBed),

  leaDrawings: (api) =>
    api.say(
      S().leaDrawings,
      () => api.clue('lea1'),
    ),

  leaDiary: (api) =>
    api.say(S().leaDiary, () => {
      api.set('readLeaDiary');
      api.clue('lea2');
    }),

  heatAlert: (api) => api.say(S().heatAlert),
  chantierSign: (api) =>
    api.say(
      api.has('pondDry')
        ? S().chantierSign
        : S().chantierSign_2,
    ),
  suitLocker: (api) => {
    if (api.has('suitTaken')) return api.say(S().suitLocker);
    api.say(S().suitLocker_2, () => {
      api.set('suitTaken');
      api.item('combinaison');
    });
  },
  workerNote: (api) =>
    api.say(S().workerNote),
  chantierCrate: (api) => api.say(S().chantierCrate),
  pixelBasket: (api) => {
    if (api.has('nutTaken')) return api.say(S().pixelBasket);
    api.say(
      S().pixelBasket_2,
      () => {
        api.set('nutTaken');
        api.item('ecrou');
      },
    );
  },
  leaToys: (api) =>
    api.say(S().leaToys, () => {
      api.set('memoHint');
      api.clue('leadBoite');
    }),
  memoCard1: (api) =>
    api.say(S().memoCard1, () => {
      api.set('memo1Found');
      api.item('memo1');
    }),
  memoCard6: (api) =>
    api.say(S().memoCard6, () => {
      api.set('memo6Found');
      api.item('memo6');
    }),
  memoCard3: (api) =>
    api.say(S().memoCard3, () => {
      api.set('memo3Found');
      api.item('memo3');
    }),
  shinyCar: (api) => {
    if (api.has('memo4Found')) return api.say(S().shinyCar);
    if (!api.has('pixelOn')) return api.say(S().shinyCar_2);
    api.say(S().shinyCar_3, () =>
      api.ui('pixelCar', () =>
        api.say(S().shinyCar_4, () => {
          api.set('memo4Found');
          api.item('memo4');
        }),
      ),
    );
  },
  musicBox: (api) => {
    api.sfx('musicBox');
    if (api.has('memo5Found')) return api.say(S().musicBox);
    api.say(S().musicBox_2, () => {
      api.set('memo5Found');
      api.item('memo5');
    });
  },

  lampBox: (api) => {
    if (api.has('hasLamp')) return api.say(S().lampBox);
    api.say(S().lampBox_2, () => {
      api.set('hasLamp');
      api.item('lampe');
    });
  },

  leaLastNote: (api) =>
    api.say(
      S().leaLastNote,
      () => api.clue('lea3'),
    ),

  // ----- étape 2 : métro -----
  lazarePoster: (api) =>
    api.say(S().lazarePoster, () => api.clue('cap6')),

  networkMap: (api) => api.say(S().networkMap),

  mareeSign: (api) => api.say(S().mareeSign),

  lostFound: (api) => {
    if (api.hasItem('capteur')) return api.say(S().lostFound);
    api.say(
      S().lostFound_2,
      () => api.item('capteur'),
    );
  },

  metroTicket: (api) => api.say(S().metroTicket),

  caisson: (api) => {
    if (api.has('noyauFound')) return api.say(S().caisson);
    api.say(
      S().caisson_2,
      () => {
        api.set('noyauFound');
        api.item('noyau');
        api.clue('cap7');
      },
    );
  },

  // ----- étape 2 : colline et tour radio -----
  obsDoor: (api) => {
    if (api.has('obsOpen')) return api.say(S().obsDoor);
    if (!api.hasItem('pelle')) return api.say(S().obsDoor_2);
    api.say(S().obsDoor_3, () => {
      api.sfx('door');
      api.set('obsOpen');
    });
  },

  telescope: (api) =>
    api.say(
      S().telescope,
      () => api.clue('lead7'),
    ),

  orbitChart: (api) => api.ui('orbit', () => api.clue('heat6')),

  obsJournal: (api) =>
    api.say(
      S().obsJournal,
      () => {
        api.set('heatForecast');
        api.clue('heat7');
      },
    ),

  // ----- étape 3 : spatioport -----
  missionBoard: (api) =>
    api.say(
      S().missionBoard,
      () => api.clue('mis8'),
    ),


  varnDesk: (api) =>
    api.say(
      S().varnDesk,
      () => api.clue('cap9'),
    ),

  codebook: (api) =>
    api.ui('codebook', () => {
      api.set('codebookRead');
      api.clue('mis9');
    }),

  archiveTerm: (api) =>
    api.ui('archives', () => {
      if (api.has('archLogin')) api.clue('mis10');
      if (api.has('archAzura')) api.clue('mis11');
      if (api.has('arch_plans')) {
        const first = !api.has('plansRead');
        api.set('plansRead');
        api.clue('lead6');
        if (first) api.say(S().archivePlans);
      }
    }),

  frecklesLetter: (api) =>
    api.say(
      S().frecklesLetter,
      () => api.clue('cap13'),
    ),

  // ----- laboratoire de culture -----
  tankFull: (api) =>
    api.say(S().tankFull),
  tankEmpty: (api) =>
    api.say(
      S().tankEmpty,
      () => api.clue('cap10'),
    ),
  tankBroken: (api) => api.say(S().tankBroken),
  cultureBoard: (api) =>
    api.say(
      S().cultureBoard,
      () => api.clue('cap11'),
    ),
  cultureCrates: (api) =>
    api.say(S().cultureCrates, () =>
      api.clue('cap12'),
    ),
  cultureDesk: (api) =>
    api.say(S().cultureDesk),

  hangarNote: (api) => api.say(S().hangarNote),

  obsConsole: (api) =>
    api.say(
      S().obsConsole,
      () => api.clue('heat5'),
    ),

  obsLog: (api) =>
    api.say(S().obsLog, () =>
      api.clue('mis6'),
    ),

  towerLadder: (api) => api.say(S().towerLadder),

  bigAntenna: (api) =>
    api.say(S().bigAntenna),

  // ----- centrale Hélios -----
  heliosSign: (api) =>
    api.say(S().heliosSign),

  heliosDoor: (api) => {
    if (api.has('turbinesOpen')) return api.say(S().heliosDoor);
    if (!api.has('pixelOn'))
      return api.say(S().heliosDoor_2);
    api.say(S().heliosDoor_3, () =>
      api.ui('pixelPower', () =>
        api.say(S().heliosDoor_4, () => {
          api.sfx('door');
          api.set('turbinesOpen');
        }),
      ),
    );
  },

  switchPanel: (api) => {
    if (api.has('heliosOn')) return api.say(S().switchPanel);
    api.ui('switches', () =>
      api.say(
        S().switchPanel_2,
        () => api.set('heliosOn'),
      ),
    );
  },

  restartPlaque: (api) => api.say(S().restartPlaque),

  turbine: (api) =>
    api.say([api.has('heliosOn') ? S().turbine : S().turbine_2]),

  techNote: (api) =>
    api.say(
      S().techNote,
      () => api.clue('lead5'),
    ),

  shuttle: (api) => {
    if (api.has('antennaTaken')) return api.say(S().shuttle);
    if (api.has('heliosOn')) {
      return api.say(
        S().shuttle_2,
        () => {
          api.set('antennaTaken');
          api.item('antenne');
        },
      );
    }
    api.say(S().shuttle_3);
  },

  controlPanel: (api) => api.say(S().controlPanel),
};
