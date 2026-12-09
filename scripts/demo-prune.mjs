// La démo (build:demo) : ne garder du chapitre 1 que ce qui sert à la démo, à la compilation.
//
// Les sources ne bougent pas : pendant la compilation, on lit leur arbre syntaxique (TypeScript) et on réécrit
// quelques listes avant de les passer à esbuild :
//   maps.ts      MAPS       seulement les cartes de DEMO_MAPS (src/chapters/vesper/demo.ts)
//   story.ts     SCRIPTS    seulement les scripts des objets de ces cartes (et ceux qu'ils appellent)
//                CLUES      seulement les indices que ces scripts donnent
//                QUESTIONS  seulement celles que ces indices ouvrent
//                ITEMS      seulement les objets qu'on peut y trouver
//                ARCHIVES   rien (l'ordinateur du spatioport n'est pas dans la démo)
//   memories.ts  MEMORIES   les souvenirs des cartes mémoire qu'on peut y trouver
//   lang/*.ts               seulement les textes dont le code de la démo se sert (voir pruneTexts)
// Le reste du code, que plus rien n'appelle, est retiré par esbuild.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const parse = (file, text) => ts.createSourceFile(file, text, ts.ScriptTarget.ES2020, true, ts.ScriptKind.TS);
const keyOf = (p) => (p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name) || ts.isNumericLiteral(p.name)) ? p.name.text : null);

/** La déclaration `const NOM = …` (exportée ou non) d'un fichier. */
function declaration(sf, name) {
  let found = null;
  sf.forEachChild(function visit(n) {
    if (found) return;
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === name) found = n;
    else n.forEachChild(visit);
  });
  if (!found) throw new Error(`${sf.fileName} : « ${name} » introuvable`);
  return found;
}
/** Le littéral d'objet ou de tableau derrière une déclaration (en passant les « as », satisfies…). */
function literal(node) {
  let n = node.initializer ?? node;
  while (n && (ts.isAsExpression(n) || ts.isSatisfiesExpression?.(n) || ts.isParenthesizedExpression(n))) n = n.expression;
  return n;
}
/** Remplace des morceaux de texte (du dernier au premier, pour garder les positions). */
function splice(text, edits) {
  for (const e of edits.sort((a, b) => b.start - a.start)) text = text.slice(0, e.start) + e.text + text.slice(e.end);
  return text;
}
const objectOf = (sf, keep) => (obj) => `{\n${obj.properties.filter((p) => keep(p)).map((p) => '  ' + p.getText(sf)).join(',\n')}\n}`;
const arrayOf = (sf, keep) => (arr) => `[\n${arr.elements.filter((e, i) => keep(e, i)).map((e) => '  ' + e.getText(sf)).join(',\n')}\n]`;
const firstString = (call) => (ts.isCallExpression(call) && call.arguments[0] && ts.isStringLiteral(call.arguments[0]) ? call.arguments[0].text : null);
const all = (re, text) => [...text.matchAll(re)].map((m) => m[1]);

/** Ce que la démo garde, calculé depuis les sources. */
export function demoManifest(root) {
  const dir = join(root, 'src/chapters/vesper');
  const read = (f) => readFileSync(join(dir, f), 'utf8');
  const demoSrc = read('demo.ts');
  const list = (name) => JSON.parse(new RegExp(`export const ${name} = (\\[[^\\]]*\\])`).exec(demoSrc)[1].replace(/'/g, '"'));
  const maps = list('DEMO_MAPS');
  const lateFlags = new Set(list('DEMO_LATE_FLAGS'));
  const lateItems = new Set(list('DEMO_LATE_ITEMS'));

  // les scripts : ceux des objets posés sur les cartes de la démo
  const mapsSf = parse('maps.ts', read('maps.ts'));
  const MAPS = literal(declaration(mapsSf, 'MAPS'));
  const builders = new Set(MAPS.properties.filter((p) => maps.includes(keyOf(p))).map((p) => p.initializer.expression.text));
  const scripts = new Set();
  mapsSf.forEachChild((n) => {
    if (ts.isFunctionDeclaration(n) && builders.has(n.name.text)) for (const s of all(/script:\s*'(\w+)'/g, n.getText(mapsSf))) scripts.add(s);
  });
  const storySrc = read('story.ts');
  const storySf = parse('story.ts', storySrc);
  const SCRIPTS = literal(declaration(storySf, 'SCRIPTS'));
  const scriptText = (name) => SCRIPTS.properties.find((p) => keyOf(p) === name)?.getText(storySf) ?? '';
  const logic = read('logic.ts');
  for (const s of all(/SCRIPTS\.(\w+)/g, logic + demoSrc)) scripts.add(s);
  // un script peut en appeler un autre
  for (let more = true; more; ) {
    more = false;
    for (const s of [...scripts]) for (const t of all(/SCRIPTS\.(\w+)/g, scriptText(s))) if (!scripts.has(t)) (scripts.add(t), (more = true));
  }
  const kept = [...scripts].map(scriptText).join('\n');

  // les souvenirs : les cartes mémoire qu'on y trouve (memoN donné par un script ou par la pelle)
  const memos = new Set(all(/item\('memo(\d)'\)/g, kept + logic).map(Number).filter((n) => {
    // la pelle (logic.ts) ne compte que si sa carte est dans la démo
    const dig = new RegExp(`g\\.map\\.id === '(\\w+)'[^\\n]*memo${n}Found`).exec(logic);
    return !dig || maps.includes(dig[1]) || kept.includes(`item('memo${n}')`);
  }));
  const memoCount = Math.max(0, ...memos);

  // les indices : ceux que ces scripts donnent, et ceux des souvenirs (le moteur donne memoN)
  const clues = new Set([...all(/clue\('(\w+)'\)/g, kept), ...all(/addClue\('(\w+)'\)/g, logic)]);
  for (let n = 1; n <= memoCount; n++) clues.add(`memo${n}`);
  // les objets : ceux que ces scripts donnent, et ceux de la logique (la batterie déterrée…) pour ces cartes
  const items = new Set([...all(/item\('(\w+)'\)/g, kept), 'battery', 'badge'].filter((i) => !lateItems.has(i) && !/^memo\d$/.test(i)));
  for (let n = 1; n <= memoCount; n++) items.add(`memo${n}`);

  // les questions : celles que ces indices ouvrent (leurs identifiants ont un tiret : 'q-heat')
  const questions = new Set();
  for (const e of literal(declaration(storySf, 'QUESTIONS')).elements) {
    const t = e.getText(storySf);
    const opens = /opensWith:\s*\[([^\]]*)\]/.exec(t);
    if (opens && all(/'(\w+)'/g, opens[1]).every((c) => clues.has(c))) questions.add(/id:\s*'([\w-]+)'/.exec(t)[1]);
  }

  return { maps, scripts, clues, questions, items, memoCount, lateFlags, lateItems };
}

/** Réécrit un fichier source du chapitre 1 pour la démo ; null s'il n'est pas concerné. */
export function pruneSource(file, text, m) {
  const name = file.replace(/\\/g, '/').split('/src/chapters/vesper/')[1];
  if (!name) return null;
  const sf = parse(file, text);
  const edits = [];
  const rewrite = (decl, render) => {
    const lit = literal(declaration(sf, decl));
    edits.push({ start: lit.getStart(sf), end: lit.getEnd(), text: render(lit) });
  };
  if (name === 'maps.ts') {
    rewrite('MAPS', objectOf(sf, (p) => m.maps.includes(keyOf(p))));
  } else if (name === 'story.ts') {
    rewrite('SCRIPTS', objectOf(sf, (p) => m.scripts.has(keyOf(p))));
    rewrite('CLUES', arrayOf(sf, (e) => m.clues.has(firstString(e))));
    rewrite('QUESTIONS', arrayOf(sf, (e) => m.questions.has(/id:\s*'([\w-]+)'/.exec(e.getText(sf))?.[1])));
    rewrite('ITEMS', objectOf(sf, (p) => m.items.has(keyOf(p))));
    rewrite('ARCHIVES', () => '[]');
  } else if (name === 'logic.ts') {
    // rien à réécrire ici : seulement les drapeaux d'après la coupure (plus bas)
  } else if (name === 'memories.ts') {
    rewrite('MEMORIES', arrayOf(sf, (_e, i) => i < m.memoCount));
  } else return null;
  return lateToFalse(splice(text, edits), m);
}

/** « A-t-on ce drapeau, cet objet d'après la coupure ? » devient false (esbuild retire la branche morte). */
function lateToFalse(text, m) {
  return text
    .replace(/\b(?:api|g\.flags|this\.flags|f)\.has\('(\w+)'\)/g, (all, f) => (m.lateFlags.has(f) ? 'false' : all))
    .replace(/\b(?:api\.hasItem|g\.items\.has)\('(\w+)'\)/g, (all, i) => (m.lateItems.has(i) ? 'false' : all));
}

/**
 * Les textes : on ne garde une clé que si son nom apparaît dans le code de la démo (`.nom`, ou 'nom' pour
 * les accès par identifiant). Certaines branches sont retirées quoi qu'il arrive (DROP), d'autres raccourcies
 * (les souvenirs : autant que MEMORIES).
 */
export function pruneTexts(file, text, used, m) {
  const sf = parse(file, text);
  // retirées partout : la fin du chapitre, les dossiers du spatioport
  const DROP_KEYS = new Set(['finale', 'archives']);
  // retirées à cet endroit : ce que l'accueil dit d'Azura, et son achat
  const DROP = new Set(['chapterInfo.azura', 'chapters.azuraFirst', 'chapters.azuraFirstChoices', 'chapters.buy', 'chapters.buyChoices', 'title.buyChapter2', 'title.price']);
  // lues par identifiant : seulement celles de la démo
  const ONLY = { places: new Set(m.maps), items: m.items, clues: m.clues, questions: m.questions };
  const top = literal(declaration(sf, file.endsWith('fr.ts') ? 'fr' : 'en'));
  const render = (node, path) => {
    if (ts.isArrayLiteralExpression(node)) {
      if (path === 'memories') return arrayOf(sf, (_e, i) => i < m.memoCount)(node);
      return node.getText(sf);
    }
    if (!ts.isObjectLiteralExpression(node)) return node.getText(sf);
    const props = node.properties.filter((p) => {
      const k = keyOf(p);
      const full = path ? `${path}.${k}` : k;
      if (k === null) return true;
      if (DROP_KEYS.has(k) || DROP.has(full)) return false;
      if (ONLY[path]) return ONLY[path].has(k);
      return used.has(k);
    });
    return `{\n${props
      .map((p) => {
        const k = keyOf(p);
        const full = path ? `${path}.${k}` : k;
        if (ts.isPropertyAssignment(p)) return `  ${p.name.getText(sf)}: ${render(p.initializer, full)}`;
        return '  ' + p.getText(sf);
      })
      .join(',\n')}\n}`;
  };
  return splice(text, [{ start: top.getStart(sf), end: top.getEnd(), text: render(top, '') }]);
}
