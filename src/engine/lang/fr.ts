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
    buyChapter2: (price: string | null) => (price ? `Acheter le chapitre 2 · ${price}` : 'Acheter le chapitre 2'),
    buySoon: 'Chapitre 2 · bientôt',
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
    restore: 'Restaurer les achats',
    restored: 'Achats restaurés.',
    restoreNone: 'Aucun achat à restaurer sur ce compte.',
    soon: 'Bientôt',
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

  game: {
    memoNoPixel: ['Une carte mémoire abîmée. Le connecteur a une forme étrange…', 'On dirait une prise faite pour un robot.'],
    memoDark: ['Pixel recule, les oreilles plaquées, et gémit.', 'Il a peur du noir : il refuse d’ouvrir sa trappe ici. Il faudra lire la carte à la lumière.'],
    memoHeat: ['Pas maintenant : la chaleur affole Pixel.'],
    memoNext: ['Pixel cligne des yeux… sa trappe se rouvre. Une autre carte.'],
    nutNoPixel: ['Tu fais sauter l’écrou dans ta main. Personne pour courir après…'],
    nutDark: ['Pixel se colle à tes jambes. Pas question de courir dans le noir.'],
    nutNoRoom: ['Pas assez de place pour lancer l’écrou par ici.'],
    tooHot: ['Il fait trop chaud… Je dois rentrer au labo, vite !'],
    rescuedFirst: ['…', 'J’ai perdu connaissance. Il faisait si chaud…', 'Pixel m’a traîné jusqu’ici, à l’abri.', 'Il est à bout de forces. Son œil vacille.'],
  },

  heat: {
    warn: (s: number) => `⚠ Abrite-toi ! ${s} s`,
    warnInside: 'Une sirène, dehors… Reste à l’abri.',
    wave: '☀ VAGUE DE CHALEUR !',
    waveInside: 'À l’abri. La vague passe dehors.',
    rising: 'Indice de chaleur en hausse…',
  },

  sonde: {
    name: 'SONDE',
    levels: ['Aucune source aux environs', 'Signal faible', 'Signal proche', 'Tout près !'],
  },

  radio: {
    title: 'RÉCEPTEUR',
    hint: 'Tourne la molette pour chercher un signal',
    close: 'Ranger le récepteur',
    locked: 'Signal détecté !',
    something: 'Quelque chose…',
    crackle: 'Grésillements',
    noise: 'Bruit',
  },

  switches: {
    title: 'DÉRIVATION',
    sub: 'Centrale Hélios — circuits principaux',
    close: 'Laisser le tableau',
    allOff: 'Les cinq circuits sont coupés.',
    progress: (n: number, total: number) => `${n} circuit${n > 1 ? 's' : ''} sur ${total} relevé${n > 1 ? 's' : ''}.`,
    powering: 'Mise sous tension…',
    ok: 'Tous les circuits sont rétablis.',
    tripped: 'Clac ! Le tableau disjoncte. Tout est retombé.',
  },

  terminal: {
    header: 'SPATIOPORT DE VESPER — ARCHIVES v2.07',
    protected: 'DOSSIER PROTÉGÉ.',
    user: 'UTILISATEUR : I.VARN',
    accessCode: 'CODE D’ACCÈS :',
    password: 'MOT DE PASSE :',
    passwordHint: 'Indice : « la mission qui n’a trouvé que de la glace »',
    open: '[ OUVRIR ]',
    login: '[ CONNEXION ]',
    backBtn: '[ RETOUR ]',
    quit: '[ QUITTER ]',
    welcome: 'Bienvenue, Dr Varn.',
    exploded: 'VUE ÉCLATÉE :',
    wrongCode: 'CODE INCORRECT.',
    wrongPassword: 'MOT DE PASSE INCORRECT.',
    empty: '/ [VIDE]',
    code: '/ [CODE]',
    logout: 'DÉCONNEXION',
    back: '◀ RETOUR',
  },

  /** Les écrans du chapitre 1 dessinés par le moteur : carte des orbites, grille de décodage, fin. */
  vesper: {
    orbitTitle: 'Carte des orbites',
    orbitSun: 'Notre soleil',
    orbitStar: 'L’étoile errante',
    orbitNext: 'Prochain passage',
    orbitPeriod: (years: string) => `Période de l’étoile errante : ${years} ans`,
    codebookTitle: 'Grille de décodage',
    codebookNote: '« Balise de synchronisation — mission Aurore. Chaque groupe de trois bips (· court, – long) code un chiffre. »',
    finale: ['Transfert du sujet 07.', 'Population transférée vers Azura :', '4 212 / 4 212', '— FIN —'],
  },

  achievement: 'Succès débloqué',
};

export type EngineText = typeof fr;
export default fr;
