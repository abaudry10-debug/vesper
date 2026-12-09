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
    price: '€0.99',
    buyChapter2: (price: string) => `Buy chapter 2 · ${price}`,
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

  achievement: 'Achievement unlocked',
};

export default en;
