// Engine text (interface shared by every chapter): English.
import type { EngineText } from './fr.js';

const en: EngineText = {
  langName: 'English',
  langLabel: (name: string) => `Language: ${name}`,

  controls: {
    up: 'Up', left: 'Left', right: 'Right', down: 'Down',
    menu: 'Menu', bag: 'Bag', journal: 'Journal', examine: 'Examine', close: 'Close',
  },

  title: {
    chapter: (n: number) => `Chapter ${n}`,
    start: 'Start',
    continue: 'Continue',
    newGame: 'New game',
    chapters: 'Chapters',
    inProgress: 'Game in progress',
    day: (n: number) => `Day ${n}`,
    buyChapter2: (price: string | null) => (price ? `Buy chapter 2 · ${price}` : 'Buy chapter 2'),
    buySoon: 'Chapter 2 · coming soon',
  },

  chapterInfo: {
    vesper: { name: 'The Awakening', tag: 'You wake up alone in a dead city.\nWhat happened here?' },
    azura: { name: 'Azura', tag: 'Two moons. A town by the lake.\nHere, everyone seems happy.' },
  },

  chapters: {
    close: 'Close',
    locked: 'Locked',
    owned: '✓ Owned',
    done: '✓ Completed',
    notStarted: 'Not started yet',
    inProgress: (progress: string) => `In progress · ${progress}`,
    azuraFirst: 'Azura follows straight on from chapter 1, which you haven’t finished yet. We suggest starting with The Awakening.',
    azuraFirstChoices: ['Go to chapter 1', 'Play Azura anyway'],
    overwrite: (name: string) => `Start a new game of “${name}”? Your current game will be erased.`,
    overwriteChoices: ['Erase and start over', 'Cancel'],
    buy: (price: string) => `Buy chapter 2, “Azura”, for ${price}?\n(Purchases aren’t set up yet: the chapter is free for now.)`,
    buyChoices: (price: string) => [`Buy · ${price}`, 'Later'],
    restore: 'Restore purchases',
    restored: 'Purchases restored.',
    restoreNone: 'No purchases to restore on this account.',
    soon: 'Coming soon',
  },

  pause: {
    title: 'Paused',
    resume: 'Resume',
    soundOn: 'Sound: on',
    soundOff: 'Sound: off',
    quit: 'Save and quit',
    saved: 'Game saved ✓',
    saveFailed: 'Can’t save on this device (private browsing?).',
    quitAnyway: 'The game couldn’t be saved. Quit anyway?',
  },

  confirm: { yes: 'Yes', no: 'No' },

  toast: {
    item: (name: string) => `New item: ${name}`,
    clue: (title: string) => `Journal updated: ${title}`,
    newQuestion: (ask: string) => `New question: ${ask}`,
    solvedQuestion: (ask: string) => `Question solved: ${ask}`,
    nutBack: 'Pixel brings back the nut!',
    rescued: 'Pixel dragged you to shelter.',
  },

  journal: {
    title: 'Journal',
    empty: 'Nothing yet. Examine your surroundings.',
    found: (n: number) => `${n} ${n === 1 ? 'discovery' : 'discoveries'}`,
    pending: (n: number) => `${n} open question${n === 1 ? '' : 's'}`,
    news: (n: number) => `${n} new`,
    newTag: 'NEW',
    noAnswer: 'No answer yet.',
    nothingToDo: 'Nothing for now',
    nothingToDoText: 'Explore, examine, search: new leads will come.',
    leadsDone: (n: number) => `Finished leads (${n})`,
    memory: (n: number) => `Memory ${n}`,
    memoryMissing: 'Missing fragment.',
    replay: '▶ Replay',
    achievements: 'Achievements',
  },

  bag: {
    title: 'Backpack',
    empty: 'Your bag is empty.',
    use: 'Use',
    on: 'Switch on',
    off: 'Switch off',
    throw: 'Throw',
    plugIn: 'Plug into Pixel',
    examine: 'Examine',
  },

  keypad: { title: 'ACCESS', missionCode: 'Mission code', cancel: 'Cancel', ok: 'Enter' },

  memory: {
    title: (n: number, title: string) => `Memory ${n} — ${title}`,
    hint: 'Tap to continue',
  },

  game: {
    memoNoPixel: ['A damaged memory card. The connector has a strange shape…', 'It looks like a plug made for a robot.'],
    memoDark: ['Pixel backs away, ears flat, whimpering.', 'He’s afraid of the dark: he won’t open his hatch here. You’ll have to read the card in the light.'],
    memoHeat: ['Not now: the heat is scaring Pixel.'],
    memoNext: ['Pixel blinks… his hatch opens again. Another card.'],
    nutNoPixel: ['You toss the nut in your hand. Nobody to chase it…'],
    nutDark: ['Pixel presses against your legs. No running around in the dark.'],
    nutNoRoom: ['Not enough room to throw the nut here.'],
    tooHot: ['It’s too hot… I have to get back to the lab, fast!'],
    rescuedFirst: ['…', 'I passed out. It was so hot…', 'Pixel dragged me here, to shelter.', 'He’s exhausted. His eye flickers.'],
  },

  heat: {
    warn: (s: number) => `⚠ Take cover! ${s}s`,
    warnInside: 'A siren, outside… Stay under cover.',
    wave: '☀ HEAT WAVE!',
    waveInside: 'Under cover. The wave rolls by outside.',
    rising: 'Heat index rising…',
  },

  sonde: {
    name: 'PROBE',
    levels: ['No source nearby', 'Weak signal', 'Signal close', 'Very close!'],
  },

  radio: {
    title: 'RECEIVER',
    hint: 'Turn the dial to search for a signal',
    close: 'Put the receiver away',
    locked: 'Signal found!',
    something: 'Something…',
    crackle: 'Crackling',
    noise: 'Static',
  },

  switches: {
    title: 'BYPASS',
    sub: 'Helios plant — main circuits',
    close: 'Leave the panel',
    allOff: 'All five circuits are off.',
    progress: (n: number, total: number) => `${n} of ${total} circuit${n === 1 ? '' : 's'} up.`,
    powering: 'Powering up…',
    ok: 'All circuits restored.',
    tripped: 'Clack! The panel trips. Everything goes dead.',
  },

  terminal: {
    header: 'VESPER SPACEPORT — ARCHIVES v2.07',
    protected: 'PROTECTED FILE.',
    user: 'USER: I.VARN',
    accessCode: 'ACCESS CODE:',
    password: 'PASSWORD:',
    passwordHint: 'Hint: “the mission that found nothing but ice”',
    open: '[ OPEN ]',
    login: '[ LOG IN ]',
    backBtn: '[ BACK ]',
    quit: '[ QUIT ]',
    welcome: 'Welcome, Dr Varn.',
    exploded: 'EXPLODED VIEW:',
    wrongCode: 'WRONG CODE.',
    wrongPassword: 'WRONG PASSWORD.',
    empty: '/ [EMPTY]',
    code: '/ [CODE]',
    logout: 'LOG OUT',
    back: '◀ BACK',
  },

  vesper: {
    orbitTitle: 'Orbit chart',
    orbitSun: 'Our sun',
    orbitStar: 'The wandering star',
    orbitNext: 'Next pass',
    orbitPeriod: (years: string) => `Wandering star’s period: ${years} years`,
    codebookTitle: 'Decoding grid',
    codebookNote: '“Synchronization beacon — Aurora mission. Each group of three beeps (· short, – long) stands for one digit.”',
    finale: ['Transferring subject 07.', 'Population transferred to Azura:', '4,212 / 4,212', '— THE END —'],
  },

  achievement: 'Achievement unlocked',
};

export default en;
