// Chapter 1 (Vesper): all its text, in English. Same shape as fr.ts.
import type { VesperText } from './fr.js';

const en: VesperText = {
  title: 'Vesper',

  places: {
    lab: 'Lazarus Lab',
  },

  threads: {
    self: 'Who am I?',
    capsules: 'The capsules',
    heat: 'The burning sky',
    missions: 'Where did they go?',
    lea: 'Betti',
    pixel: 'Pixel’s memories',
    leads: 'Next steps',
  },

  clues: {
    self1: { title: 'Capsule 07', text: 'On my capsule, a plate: “SUBJECT 07”. No name. Just this number.' },
    self2: { title: 'The terminal', text: '“COLLECTIVE TRANSFER: COMPLETE. 4,211 / 4,212.” A transfer of what? To where? And why not me?' },
    self3: { title: 'Team photo', text: 'The Lazarus program team. In the middle, a woman with a badge: “Dr I. Varn”. On the back: “Thank you to all our volunteers.”' },
    cap1: { title: 'The register', text: 'Hundreds of names, each followed by a tick: “transferred”. The last one, “Subject 07”, has no tick.' },
    cap2: { title: 'Frosted capsules', text: 'The other capsules are sealed. Under the frost, still shapes.' },
  },

  items: {
    badge: { name: 'Lazarus Badge', text: 'Access badge for the lab. The photo has faded.' },
  },

  intro: [
    '…',
    'LAZARUS system: waking subject 07.',
    'Vital signs: stable. Memory: fragmented.',
    'Sleep duration: ERROR — value out of range.',
    'Good luck.',
  ],
  wakeUp: [
    'Where am I…?',
    'I can’t remember anything. Not even my name.',
    '(Press A to examine your surroundings. Your journal keeps track of everything you find.)',
  ],

  s: {
    // ----- lab -----
    capsule07: ['My capsule. The glass is still warm.', 'A plate: “SUBJECT 07”. No name. Just this number.'],
    capsuleFrost: ['A sealed capsule, covered in frost.', 'Inside… a still shape. It isn’t breathing. Or so slowly…'],
    terminal: ['The terminal crackles.', '“COLLECTIVE TRANSFER: COMPLETE.”', '“4,211 / 4,212.”', 'Transfer? Of what? And why not me?'],
    register: ['A register lies open on a lectern.', 'Hundreds of names, each followed by a small tick: “transferred”.', 'The last one, “Subject 07”, has no tick.'],
    deadTerminal: ['A dead screen. Its cables melted in the heat.'],
    lockerEmpty: ['The locker is empty now.'],
    locker: [
      'A locker, ajar. Inside: a badge and a photo.',
      'The Lazarus program team. In the middle, a woman: “Dr I. Varn”.',
      'On the back: “Thank you to all our volunteers.”',
      'You take the Lazarus Badge.',
    ],
    labDoorOpen: ['The door is open. Outside, an orange light.'],
    labDoor: ['The door is locked.', 'A badge reader blinks red.'],
    labEntrance: ['The entrance to the Lazarus Lab.'],
    heatAlert: [
      'A yellow and black warning poster:',
      '“HEAT WAVES — When the siren sounds, take shelter inside a building at once.”',
      '“Never stay in the sun during a wave. The shade of a wall won’t last long.”',
    ],
  },
};

export default en;
