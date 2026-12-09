// Chapitre 1 (Vesper) : tous ses textes, en français (la référence). en.ts a exactement la même forme.
// Les scripts (story.ts) piochent ici leurs répliques : un tableau = une bulle par ligne.

const fr = {
  title: 'Vesper',

  places: {
    lab: 'Laboratoire Lazare',
  },

  threads: {
    self: 'Qui suis-je ?',
    capsules: 'Les capsules',
    heat: 'Le ciel brûlant',
    missions: 'Où sont-ils partis ?',
    lea: 'Betti',
    pixel: 'Les souvenirs de Pixel',
    leads: 'Pour avancer',
  },

  clues: {
    self1: { title: 'Capsule 07', text: 'Sur ma capsule, une plaque : « SUJET 07 ». Pas de nom, juste ce numéro.' },
    self2: { title: 'Le terminal', text: '« TRANSFERT COLLECTIF : TERMINÉ. 4 211 / 4 212. » Transfert de quoi ? Vers où ? Et pourquoi pas moi ?' },
    self3: { title: 'Photo d’équipe', text: 'L’équipe du programme Lazare. Au centre, une femme au badge « Dr I. Varn ». Au dos : « Merci à tous les volontaires. »' },
    cap1: { title: 'Le registre', text: 'Des centaines de noms, chacun suivi d’une coche : « transféré ». Le dernier, « Sujet 07 », n’a pas de coche.' },
    cap2: { title: 'Capsules givrées', text: 'Les autres capsules sont scellées. Sous le givre, on devine des formes immobiles.' },
  },

  items: {
    badge: { name: 'Badge Lazare', text: 'Badge d’accès du laboratoire. La photo est effacée.' },
  },

  intro: [
    '…',
    'Système LAZARE : réveil du sujet 07.',
    'Constantes vitales : stables. Mémoire : fragmentée.',
    'Durée du sommeil : ERREUR — valeur hors limites.',
    'Bonne chance.',
  ],
  wakeUp: [
    'Où suis-je… ?',
    'Je ne me souviens de rien. Pas même de mon nom.',
    '(Touche A pour examiner ce qui t’entoure. Ton journal garde la trace de tout ce que tu découvres.)',
  ],

  s: {
    // ----- laboratoire -----
    capsule07: ['Ma capsule. Le verre est encore tiède.', 'Une plaque : « SUJET 07 ». Pas de nom, juste ce numéro.'],
    capsuleFrost: ['Une capsule scellée, couverte de givre.', 'À l’intérieur… une forme immobile. Elle ne respire pas. Ou si lentement…'],
    terminal: ['Le terminal grésille.', '« TRANSFERT COLLECTIF : TERMINÉ. »', '« 4 211 / 4 212. »', 'Transfert ? De quoi ? Et pourquoi pas moi ?'],
    register: ['Un registre ouvert sur un pupitre.', 'Des centaines de noms, chacun suivi d’une petite coche : « transféré ».', 'Le dernier, « Sujet 07 », n’a pas de coche.'],
    deadTerminal: ['Écran éteint. Ses câbles ont fondu dans la chaleur.'],
    lockerEmpty: ['Le casier est vide maintenant.'],
    locker: [
      'Un casier entrouvert. Dedans : un badge et une photo.',
      'L’équipe du programme Lazare. Au centre, une femme : « Dr I. Varn ».',
      'Au dos : « Merci à tous les volontaires. »',
      'Tu prends le Badge Lazare.',
    ],
    labDoorOpen: ['La porte est ouverte. Dehors, une lumière orange.'],
    labDoor: ['La porte est verrouillée.', 'Un lecteur de badge clignote en rouge.'],
    labEntrance: ['L’entrée du laboratoire Lazare.'],
    heatAlert: [
      'Une affiche d’alerte, jaune et noire :',
      '« VAGUES DE CHALEUR — À la sirène, abritez-vous immédiatement dans un bâtiment. »',
      '« Ne restez jamais au soleil pendant une vague. L’ombre des murs ne suffit pas longtemps. »',
    ],
  },
};

export type VesperText = typeof fr;
export default fr;
