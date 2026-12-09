// Textes du moteur (interface commune à tous les chapitres) : la référence en français.
// en.ts doit avoir exactement la même forme.

const fr = {
  /** Écrit dans la langue elle-même : le bouton qui propose de passer à cette langue. */
  langName: 'Français',
  langLabel: (name: string) => `Langue : ${name}`,

  controls: {
    up: 'Haut', left: 'Gauche', right: 'Droite', down: 'Bas',
    menu: 'Menu', bag: 'Sac', journal: 'Journal', examine: 'Examiner', close: 'Fermer',
  },

  title: {
    chapter: (n: number) => `Chapitre ${n}`,
    start: 'Commencer',
    continue: 'Continuer',
    newGame: 'Nouvelle partie',
    chapters: 'Chapitres',
    inProgress: 'Partie en cours',
    day: (n: number) => `Jour ${n}`,
    price: '0,99 €',
    buyChapter2: (price: string) => `Acheter le chapitre 2 · ${price}`,
  },

  chapterInfo: {
    vesper: { name: 'Le Réveil', tag: 'Tu te réveilles seul dans une ville morte.\nQue s’est-il passé ici ?' },
    azura: { name: 'Azura', tag: 'Deux lunes. Une ville au bord du lac.\nIci, tout le monde a l’air heureux.' },
  },

  chapters: {
    close: 'Fermer',
    locked: 'À débloquer',
    owned: '✓ Acheté',
    done: '✓ Terminé',
    notStarted: 'Pas encore commencé',
    inProgress: (progress: string) => `En cours · ${progress}`,
    azuraFirst: 'Azura est la suite directe du chapitre 1. Tu ne l’as pas encore terminé : on te conseille de commencer par Le Réveil.',
    azuraFirstChoices: ['Voir le chapitre 1', 'Lancer Azura quand même'],
    overwrite: (name: string) => `Commencer une nouvelle partie de « ${name} » ? Ta partie en cours sera écrasée.`,
    overwriteChoices: ['Écraser et recommencer', 'Annuler'],
    buy: (price: string) => `Acheter le chapitre 2, « Azura », pour ${price} ?\n(L’achat n’est pas encore en place : le chapitre est offert pour l’instant.)`,
    buyChoices: (price: string) => [`Acheter · ${price}`, 'Plus tard'],
  },

  pause: {
    title: 'Pause',
    resume: 'Reprendre',
    soundOn: 'Son : activé',
    soundOff: 'Son : coupé',
    quit: 'Sauvegarder et quitter',
    saved: 'Partie sauvegardée ✓',
    saveFailed: 'Sauvegarde impossible sur cet appareil (navigation privée ?).',
    quitAnyway: 'La partie n’a pas pu être sauvegardée. Quitter quand même ?',
  },

  confirm: { yes: 'Oui', no: 'Non' },

  toast: {
    item: (name: string) => `Objet obtenu : ${name}`,
    clue: (title: string) => `Journal mis à jour : ${title}`,
    newQuestion: (ask: string) => `Nouvelle question : ${ask}`,
    solvedQuestion: (ask: string) => `Question résolue : ${ask}`,
    nutBack: 'Pixel rapporte l’écrou !',
    rescued: 'Pixel t’a ramené à l’abri.',
  },

  journal: {
    title: 'Journal',
    empty: 'Rien encore. Examine ce qui t’entoure.',
    found: (n: number) => `${n} découverte${n > 1 ? 's' : ''}`,
    pending: (n: number) => `${n} question${n > 1 ? 's' : ''} en suspens`,
    news: (n: number) => `${n} nouveau${n > 1 ? 'x' : ''}`,
    newTag: 'NOUVEAU',
    noAnswer: 'Pas encore de réponse.',
    nothingToDo: 'Rien en cours',
    nothingToDoText: 'Explore, examine, fouille : de nouvelles pistes viendront.',
    leadsDone: (n: number) => `Pistes terminées (${n})`,
    memory: (n: number) => `Souvenir ${n}`,
    memoryMissing: 'Fragment manquant.',
    replay: '▶ Revoir',
    achievements: 'Succès',
  },

  bag: {
    title: 'Sac à dos',
    empty: 'Ton sac est vide.',
    use: 'Utiliser',
    on: 'Allumer',
    off: 'Éteindre',
    throw: 'Lancer',
    plugIn: 'Brancher sur Pixel',
    examine: 'Examiner',
  },

  keypad: { title: 'ACCÈS', missionCode: 'Code de mission', cancel: 'Annuler', ok: 'Valider' },

  memory: {
    title: (n: number, title: string) => `Souvenir ${n} — ${title}`,
    hint: 'Touche pour continuer',
  },

  achievement: 'Succès débloqué',
};

export type EngineText = typeof fr;
export default fr;
