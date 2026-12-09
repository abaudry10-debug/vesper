// Chapitre 2 : Azura — l'histoire de la tranche verticale.
// L'oubli se glisse par petites touches : chaque bizarrerie a une explication innocente,
// et le journal les note sans les commenter. Le joueur ne comprendra qu'après coup.
import type { Clue, ItemDef, Question, Script, Thread } from '../../engine/content.js';
import { chapterDone, readLegacy } from '../../engine/legacy.js';
import { localized } from '../../engine/i18n.js';
import { A, S } from './lang/index.js';

type Texts = ReturnType<typeof A>;
/** Un indice dont le titre et le texte suivent la langue. */
const clue = (id: keyof Texts['clues'], thread: string, doneWhen?: string): Clue =>
  localized({ id, thread, ...(doneWhen ? { doneWhen } : {}) }, () => A().clues[id]);
/** Une question du journal dont l'énoncé et la réponse suivent la langue. */
const question = (q: Omit<Question, 'ask' | 'answer'>): Question =>
  localized(q, () => (A().questions as Record<string, { ask: string; answer: string }>)[q.id]);
/** Un objet du sac dont le nom et la description suivent la langue. */
const item = (id: keyof Texts['items'], usable = false): ItemDef => localized(usable ? { usable } : {}, () => A().items[id]);

const ICONS: Record<keyof Texts['threads'], string> = { arrivee: '◉', ville: '▣', eaux: '≈', betti: '✿', ecole: '✎', leads: '★' };
export const THREADS_AZ: Thread[] = (Object.keys(ICONS) as (keyof Texts['threads'])[]).map((id) =>
  localized({ id, icon: ICONS[id] }, () => ({ title: A().threads[id] })),
);

export const CLUES_AZ: Clue[] = [
  clue('az1', 'arrivee'),
  clue('azPylone', 'arrivee'),
  clue('az2', 'arrivee'),
  clue('azCentre', 'arrivee'),
  clue('azServeurs', 'arrivee'),
  clue('azNavette', 'arrivee'),
  clue('az3', 'ville'),
  clue('azEnfant', 'ville'),
  clue('azEtiquette', 'ville'),
  clue('azIlda', 'ville'),
  clue('azJoss', 'eaux'),
  clue('azRepere', 'eaux'),
  clue('azPoisson', 'eaux'),
  clue('azMaree', 'eaux'),
  clue('azJossOubli', 'eaux'),
  clue('azLunes', 'eaux'),
  clue('az4', 'eaux'),
  clue('az5', 'eaux'),
  clue('az7', 'eaux'),
  clue('azNora2', 'eaux'),
  clue('azBetti', 'betti'),
  clue('azPixel', 'betti'),
  clue('azLecon1', 'ecole'),
  clue('azLecon2', 'ecole'),
  clue('azMina', 'ecole'),
  clue('azCarnet', 'eaux'),
  clue('azOskar', 'arrivee'),
  clue('azCulture', 'arrivee'),
  clue('azSchema', 'arrivee'),
  clue('azMurOskar', 'arrivee'),
  clue('azOskarPeur', 'arrivee'),
  clue('azLecon5', 'arrivee'),
  clue('azChargeGlobal', 'arrivee'),
  clue('azMedecin', 'arrivee'),
  clue('az07', 'arrivee'),
  clue('azJet', 'arrivee'),
  clue('azIris', 'arrivee'),
  clue('azVidange', 'arrivee'),
  clue('azPX07', 'arrivee'),
  clue('azGrande', 'eaux'),
  clue('azSirene', 'eaux'),
  clue('azVague', 'eaux'),
  clue('azJoss4', 'eaux'),
  clue('azLecon4', 'ecole'),
  clue('azAveu', 'arrivee'),
  clue('azPlans', 'arrivee'),
  clue('azR7', 'arrivee'),
  clue('r7Pixel', 'betti'),
  clue('azChute', 'arrivee'),
  clue('azOubli', 'ville'),
  clue('azPixel2', 'betti'),
  clue('azBettiRetour', 'betti'),
  clue('azLecon3', 'ecole'),
  clue('azl1', 'leads', 'bettiMet'),
  clue('azl2', 'leads', 'drawingSeen'),
  clue('azl3', 'leads', 'lesson1Heard'),
  clue('azlAide', 'leads', 'helpDone'),
  clue('azl4', 'leads', 'jour2'),
  clue('azl6', 'leads', 'tideWitnessed'),
  clue('azlNuit2', 'leads', 'jour3'),
  clue('azl7', 'leads', 'carnetRead'),
  clue('azl12', 'leads', 'j4Moons'),
  clue('azl13', 'leads', 'sireneOn'),
  clue('azl14', 'leads', 'barqueOk'),
  clue('azl15', 'leads', 'jossSaved'),
  clue('azl16', 'leads', 'j4Confession'),
  clue('azl17', 'leads', 'j4Plans'),
  clue('azl18', 'leads', 'r7Started'),
  clue('r7l1', 'leads', 'bs1Taken'),
  clue('r7l2', 'leads', 'bs1Charged'),
  clue('r7l3', 'leads', 'pixelOn'),
  clue('r7l4', 'leads', 'pixelSent'),
  clue('azl19', 'leads', 'bettiJoins'),
  clue('azl19b', 'leads', 'pixel2'),
  clue('azl20', 'leads', 'bettiRestored'),
  clue('azlCabane', 'leads', 'cabaneOpen'),
  clue('azl8', 'leads', 'centreIn'),
  clue('azlOskar', 'leads', 'oskarDeal'),
  clue('azlCinq', 'leads', 'ficheVue'),
  clue('azlAncres', 'leads', 'ancresOk'),
  clue('azlDormir', 'leads', 'aube'),
  clue('azlAube', 'leads', 'lesson5Heard'),
  clue('azDernier', 'leads'),
  clue('azlCode', 'leads', 'centreOpen'),
  clue('azl9', 'leads', 'inflowCut'),
  clue('azlManivelle', 'leads', 'crankOn'),
  clue('azl10', 'leads', 'drained'),
  clue('azl11', 'leads', 'pxFound'),
  clue('azl5', 'leads', 'lesson2Heard'),
];

export const QUESTIONS_AZ: Question[] = [
  question({ id: 'q-px07', thread: 'arrivee', opensWith: ['azPX07'], answeredBy: 'azPlans' }),
  question({ id: 'q-sommeil', thread: 'arrivee', opensWith: ['az1'], answeredBy: 'az2' }),
  question({ id: 'q-cloche', thread: 'eaux', opensWith: ['azJoss', 'azRepere'], answeredBy: 'az4' }),
];

export const ITEMS_AZ: Record<string, ItemDef> = {
  canne: item('canne', true),
  pince: item('pince', true),
  cable: item('cable', true),
  liaison: item('liaison', true),
  bs1Vide: item('bs1Vide', true),
  battery: item('battery', true),
  carnetJoss: item('carnetJoss', true),
  bulletin0: item('bulletin0', true),
  fruit: item('fruit', true),
  maquette: item('maquette', true),
  badge: item('badge', true),
  manivelle: item('manivelle', true),
  cleCabane: item('cleCabane', true),
};


export const SCRIPTS_AZ: Record<string, Script> = {
  // ---------- le champ des cuves ----------
  cuve07: (api) =>
    api.say(S().cuve07, () => api.clue('az1')),
  cuve: (api) =>
    api.say(
      api.has('az1Cuves')
        ? S().cuve
        : S().cuve_2,
      () => {
        api.set('az1Cuves');
        api.clue('az1');
      },
    ),
  centreClonage: (api) =>
    api.say(
      api.hasItem('badge')
        ? S().centreClonage
        : S().centreClonage_2,
      () => api.clue('azCentre'),
    ),
  serveurs: (api) =>
    api.say(
      api.has('chargeGlobal')
        ? S().serveurs
        : api.has('powerOn')
          ? S().serveurs_2
          : api.has('drained')
            ? S().serveurs_3
            : S().serveurs_4,
      () => api.clue('azServeurs'),
    ),
  navette: (api) =>
    api.say(
      S().navette,
      () => api.clue('azNavette'),
    ),
  cuveLog: (api) =>
    api.say(
      S().cuveLog,
      () => api.clue('az2'),
    ),

  // ---------- le chemin ----------
  panneauVille: (api) =>
    api.say(S().panneauVille, () => api.clue('az3')),
  repere: (api) =>
    api.say(S().repere, () => api.clue('azRepere')),
  joss: (api) => {
    if (api.has('jossTalk')) return api.say(S().joss);
    api.say(
      S().joss_2,
      () => {
        api.set('jossTalk');
        api.clue('azJoss');
      },
    );
  },

  // ---------- Nouvelle-Vesper ----------
  bettiAccueil: (api) => {
    const memos = (readLegacy().vesper?.data?.memos as number[] | undefined) ?? [];
    api.say(
      [
        S().memos,
        S().memos_2,
        S().memos_3,
        S().memos_4,
        S().memos_5,
        memos.length ? S().memos_6 : S().memos_7,
        S().memos_8,
        S().memos_9,
        S().memos_10,
      ],
      () => {
        api.set('bettiMet');
        api.clue('azBetti');
        api.clue('azl2');
        api.clue('azl3');
      },
    );
  },
  nomVille: (api) =>
    api.say(S().nomVille, () => api.clue('az3')),
  tableau: (api) => api.say(S().tableau),
  sirene: (api) =>
    api.say(
      api.has('sireneOn')
        ? S().sirene
        : api.has('jour4') && api.has('j4Moons')
          ? [S().sirene_2, ...(api.hasItem('cable') && api.hasItem('pince') ? S().sirene_3 : S().sirene_4)]
          : api.has('tomTalk')
        ? S().sirene_5
        : S().sirene_6,
    ),
  tom: (api) => {
    if (api.has('jour4')) {
      if (api.has('vague')) return api.say(S().tom);
      if (api.has('sireneOn')) return api.say(S().tom_2);
      if (!api.has('j4Moons')) return api.say(S().tom_3);
      if (api.hasItem('pince')) return api.say(S().tom_4);
      return api.say(
        S().tom_5,
        () => api.item('pince'),
      );
    }
    if (api.has('lakeScene') && !api.has('jour2')) return api.say(S().tom_6);
    if (api.has('tomTalk')) return api.say(S().tom_7);
    api.say(
      S().tom_8,
      () => {
        api.set('tomTalk');
        api.clue('az5');
      },
    );
  },
  ilda: (api) => {
    if (api.has('lakeScene') && !api.has('jour2')) return api.say(S().ilda);
    if (!api.has('ildaTalk')) {
      return api.say(
        S().ilda_2,
        () => {
          api.set('ildaTalk');
          api.item('fruit');
        },
      );
    }
    if (api.has('tideRead') && !api.has('ildaTwice')) {
      return api.say(
        S().ilda_3,
        () => {
          api.set('ildaTwice');
          api.clue('azIlda');
        },
      );
    }
    api.say(S().ilda_4);
  },
  nora: (api) => {
    if (api.has('jour4')) {
      if (api.has('vague')) return api.say(S().nora);
      if (!api.has('j4Moons')) return api.say(S().nora_2);
      return api.say(S().nora_3);
    }
    if (api.has('jour2')) {
      return api.say(S().nora_4, () => api.clue('azNora2'));
    }
    if (api.has('noraTalk')) return api.say(S().nora_5);
    api.say(
      S().nora_6,
      () => {
        api.set('noraTalk');
        api.clue('az7');
      },
    );
  },
  enfant: (api) => {
    if (api.has('enfantTalk')) return api.say([api.has('jour4') ? S().enfant : S().enfant_2]);
    api.say(S().enfant_3, () => {
      api.set('enfantTalk');
      api.clue('azEnfant');
    });
  },
  passant1: (api) => api.say(api.has('lakeScene') && !api.has('jour2') ? S().passant1 : S().passant1_2),
  passant2: (api) => api.say(S().passant2),
  passant3: (api) => api.say(api.has('lakeScene') && !api.has('jour2') ? S().passant3 : S().passant3_2),
  passant4: (api) => api.say(S().passant4),
  pylone: (api) =>
    api.say(S().pylone, () => api.clue('azPylone')),
  solaire: (api) => api.say(S().solaire),
  antenne: (api) => api.say(S().antenne),
  pieces: (api) => api.say(S().pieces),
  maison: (api) => api.say(S().maison),
  etiquette: (api) =>
    api.say(S().etiquette, () => api.clue('azEtiquette')),
  pilotes: (api) => api.say(S().pilotes),
  ecranPilotes: (api) => api.say(S().ecranPilotes),
  console47: (api) => api.say(api.has('j4Plan') ? S().console47 : S().console47_2),
  tablePilotes: (api) => api.say(S().tablePilotes),
  casiers: (api) => api.say(S().casiers),
  irisPilotes: (api) => api.say(api.has('chargeGlobal') ? S().irisPilotes : api.has('pixel2') ? S().irisPilotes_2 : api.has('oubli') ? S().irisPilotes_3 : api.has('j4Plan') ? S().irisPilotes_4 : S().irisPilotes_5),
  oskarPilotes: (api) => api.say(api.has('oubli') ? S().oskarPilotes : api.has('j4Plan') ? S().oskarPilotes_2 : S().oskarPilotes_3),
  bettiPilotes: (api) => api.say(S().bettiPilotes),
  fauteuil: (api) => api.say([S().fauteuil, api.has('pixel2') ? S().fauteuil_2 : S().fauteuil_3]),
  bettiServ: (api) => api.say(S().bettiServ),
  bettiCult: (api) => api.say(api.has('bettiRestored') ? S().bettiCult : S().bettiCult_2),
  bettiPlans: (api) => api.say(api.has('j4Plan') ? S().bettiPlans : S().bettiPlans_2),
  irisAtelier: (api) => api.say(S().irisAtelier),
  oskarAtelier: (api) => api.say(S().oskarAtelier),
  atelierFerme: (api) => api.say(S().atelierFerme),
  banc: (api) => api.say(S().banc),
  horloge: (api) => api.say(S().horloge),
  fleurs: (api) => api.say(S().fleurs),
  lampe: (api) => api.say(S().lampe),

  // ---------- l'atelier ----------
  dessin: (api) =>
    api.say(S().dessin, () => {
      api.set('drawingSeen');
      api.clue('azPixel');
    }),
  etagere: (api) => api.say(S().etagere),
  etabli: (api) => api.say(S().etabli),
  lit: (api) => api.say(S().lit),
  bettiVague: (api) => api.say(api.has('jossSaved') ? S().bettiVague : api.has('barqueOk') ? S().bettiVague_2 : S().bettiVague_3),
  noraQuai: (api) => api.say(S().noraQuai),
  tomQuai: (api) => api.say(S().tomQuai),
  ildaQuai: (api) => api.say(S().ildaQuai),
  oskarQuai: (api) => api.say(S().oskarQuai),
  bettiQuai: (api) => api.say(S().bettiQuai),
  jossQuai: (api) => api.say(S().jossQuai),
  barqueIle: (api) => api.say(S().barqueIle),
  bettiLac: (api) => api.say(S().bettiLac),
  betti: (api) => {
    if (!api.has('drawingSeen')) return api.say(S().betti);
    if (api.has('jour4')) {
      if (!api.has('j4Moons')) return api.say(S().betti_2);
      if (api.has('sireneOn')) return api.say(S().betti_3);
      return api.say(S().betti_4);
    }
    if (api.has('jour3')) {
      if (api.has('carnetGiven'))
        return api.say(S().betti_5);
      if (api.has('carnetRead')) return api.say(S().betti_6);
      return api.say(S().betti_7);
    }
    if (api.has('jour2')) {
      if (api.has('lesson2Heard')) return api.say(S().betti_8);
      return api.say(S().betti_9);
    }
    if (api.has('pixelTalk')) {
      if (!api.has('lesson1Heard')) return api.say(S().betti_10);
      if (!api.has('helpDone')) return api.set('helpNow');
      if (!api.has('lakeScene')) return api.set('lakeNow');
      return api.say(S().betti_11);
    }
    api.say(
      [
        S().betti_12,
        S().betti_13,
        S().betti_14,
        S().betti_15,
        S().betti_16,
        chapterDone('vesper')
          ? S().betti_17
          : S().betti_18,
        S().betti_19,
        api.has('lesson1Heard')
          ? S().betti_20
          : S().betti_21,
      ],
      () => {
        api.set('pixelTalk');
        api.clue('azl4');
        if (api.has('lesson1Heard')) api.set('helpNow');
      },
    );
  },

  // ---------- jour 3 ----------
  cabaneFermee: (api) =>
    api.has('cabaneOpen')
      ? api.say(S().cabaneFermee)
      : api.has('jour3')
      ? api.say(api.hasItem('cleCabane') ? S().cabaneFermee_2 : S().cabaneFermee_3, () => api.clue('azlCabane'))
      : api.say(S().cabaneFermee_4),
  canne: (api) =>
    api.say(S().canne, () => {
      api.set('canneTaken');
      api.item('canne');
    }),
  filets: (api) => api.say(S().filets),
  etagereJoss: (api) => api.say(S().etagereJoss),
  tonneau: (api) => api.say(S().tonneau),
  carnetJoss: (api) =>
    api.has('carnetRead') ? api.say(S().carnetJoss) :
    api.say(
      S().carnetJoss_2,
      () => {
        api.set('carnetRead');
        api.clue('azCarnet');
        api.say(S().carnetJoss_3);
      },
    ),
  oskar: (api) => {
    if (api.has('oskarDeal')) return api.say(S().oskar);
    api.say(
      [
        S().oskar_2,
        S().oskar_3,
        S().oskar_4,
        S().oskar_5,
        S().oskar_6,
        ...(api.has('carnetRead') ? S().oskar_7 : []),
        S().oskar_8,
        S().oskar_9,
        S().oskar_10,
      ],
      () => {
        api.set('oskarDeal');
        api.clue('azOskar');
        api.clue('azl8');
      },
    );
  },
  oskarGuet: (api) => {
    if (api.has('centreOpen')) return api.say(S().oskarGuet);
    if (api.has('badgeGiven')) {
      return api.say(
        api.has('codeHint')
          ? S().oskarGuet_2
          : S().oskarGuet_3,
      );
    }
    api.say(
      S().oskarGuet_4,
      () => {
        api.set('badgeGiven');
        api.item('badge');
        api.clue('azlCode');
      },
    );
  },
  oskarIn: (api) => api.say(S().oskarIn),
  iris: (api) =>
    api.has('jour4')
      ? api.say(api.has('vague') ? S().iris : api.has('j4Moons') ? S().iris_2 : S().iris_3)
      : api.say(
      S().iris_4,
      () => api.clue('azIris'),
    ),
  baie: (api) =>
    api.say(
      api.has('drained')
        ? S().baie
        : api.has('inflowCut')
          ? S().baie_2
          : S().baie_3,
      () => api.clue('azl9'),
    ),
  planCentre: (api) =>
    api.say(S().planCentre),
  bureauProf: (api) => {
    if (api.has('maquetteTaken')) return api.say(S().bureauProf);
    if (!api.has('ecoleVide') && !(api.has('oubli') && !api.has('aube')))
      return api.say(S().bureauProf_2);
    api.say(S().bureauProf_3, () => {
      api.set('maquetteTaken');
      api.item('maquette');
    });
  },
  cableServeurs: (api) => {
    if (!api.has('powerOn')) return api.say(S().cableServeurs);
    api.say(S().cableServeurs_2, () => {
      api.set('cableTaken');
      api.item('cable');
    });
  },
  oskarNuit: (api) => api.say(S().oskarNuit),
  bettiAube: (api) => api.say(S().bettiAube),
  etagereOskar: (api) =>
    api.say(S().etagereOskar),
  tableOskar: (api) =>
    api.say(S().tableOskar),
  litOskar: (api) =>
    api.say(S().litOskar),
  sortieSecours: (api) => api.say(S().sortieSecours),
  armoireSecours: (api) => {
    if (api.has('crankTaken')) return api.say(S().armoireSecours);
    api.say(S().armoireSecours_2, () => {
      api.set('crankTaken');
      api.item('manivelle');
    });
  },
  porteServeurs: (api) => api.say(S().porteServeurs),
  rack: (api) => api.say(S().rack),
  ecranMural: (api) => api.say(api.has('powerOn') ? S().ecranMural : S().ecranMural_2),
  petiteVitre: (api) => api.say(S().petiteVitre),
  priseEau: (api) => api.say(S().priseEau),
  sortieCulture: (api) => api.say(S().sortieCulture),
  sortieFontaines: (api) => api.say(S().sortieFontaines),
  sortieServeurs: (api) => api.say(S().sortieServeurs),
  serveurPX: (api) =>
    api.say(
      [
        S().serveurPX,
        S().serveurPX_2,
        S().serveurPX_3,
        S().serveurPX_4,
        S().serveurPX_5,
        S().serveurPX_6,
        ...((readLegacy().vesper?.data?.memos as number[] | undefined) ?? []).includes(6)
          ? S().serveurPX_7
          : S().serveurPX_8,
        S().serveurPX_9,
      ],
      () => api.set('serverRead'),
    ),
  // ---------- la salle de culture ----------
  noms: (api) =>
    api.say(S().noms, () => api.set('cultureNoms')),
  etape1: (api) => api.say(S().etape1),
  etape2: (api) => api.say(S().etape2),
  etape3: (api) => api.say(S().etape3),
  etape4: (api) => api.say(S().etape4, () => api.clue('azCulture')),
  berceau: (api) => api.say(S().berceau),
  berceau07: (api) =>
    api.say(
      S().berceau07,
      () => api.clue('az07'),
    ),
  carnetMedecin: (api) =>
    api.say(
      S().carnetMedecin,
      () => api.clue('azMedecin'),
    ),

  // ---------- l'école ----------
  enseigneEcole: (api) => api.say(S().enseigneEcole),
  tableauClasse: (api) => api.say(S().tableauClasse),
  pupitre: (api) => api.say(S().pupitre),
  lecon: (api) => {
    if (api.has('jour5')) {
      if (api.has('lesson5Heard')) return api.say(S().lecon);
      return api.say(
        S().lecon_2,
        () => {
          api.set('lesson5Heard');
          api.clue('azLecon5');
        },
      );
    }
    if (api.has('jour4')) {
      if (api.has('lesson4Heard')) return api.say(S().lecon_3);
      return api.say(
        S().lecon_4,
        () => {
          api.set('lesson4Heard');
          api.clue('azLecon4');
        },
      );
    }
    if (api.has('jour3')) {
      if (api.has('lesson3Heard')) return api.say(S().lecon_5);
      return api.say(
        S().lecon_6,
        () => {
          api.set('lesson3Heard');
          api.clue('azLecon3');
        },
      );
    }
    if (api.has('jour2')) {
      if (api.has('lesson2Heard')) return api.say(S().lecon_7);
      return api.say(
        S().lecon_8,
        () => {
          api.set('lesson2Heard');
          api.clue('azLecon2');
          api.clue('azMina');
        },
      );
    }
    if (api.has('lesson1Heard')) return api.say(S().lecon_9);
    api.say(
      S().lecon_10,
      () => {
        api.set('lesson1Heard');
        api.clue('azLecon1');
      },
    );
  },
  mina: (api) => {
    if (api.has('lesson3Heard')) return api.say(S().mina);
    if (api.has('lesson2Heard')) {
      return api.say(S().mina_2);
    }
    api.say(S().mina_3);
  },
  lio: (api) => api.say(api.has('jour2') ? S().lio : S().lio_2),
  pao: (api) => api.say(api.has('jour2') ? S().pao : S().pao_2),
};
