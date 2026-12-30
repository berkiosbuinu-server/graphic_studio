/**
 * Traducteur prudent des formules Excel vers des expressions BERKIOS.
 *
 * Les noms de fonctions viennent du registre unique (function-registry) : une
 * fonction n'est « reconnue » que si le moteur de calcul sait l'exécuter. Les
 * fonctions Excel connues mais non exécutables, les inconnues et les formules
 * syntaxiquement invalides sont conservées avec un diagnostic explicite plutôt
 * que converties silencieusement en une expression incorrecte.
 *
 * Le résultat porte `executable` : true uniquement si la formule entière peut
 * être recalculée par le runtime BERKIOS.
 */
import { parseFormula, collectFunctionNames, walk } from './formula-parser.mjs';
import { externalBooksInAst } from './external-links.mjs';
import { executableFunctionNames, frenchName, getFunction, KNOWN_UNSUPPORTED } from './function-registry.mjs';

/** Applique `transform` aux seuls segments hors chaînes de texte. */
function outsideStrings(expr, transform) {
  return expr.split(/("(?:[^"]|"")*")/).map((part, i) => (i % 2 ? part : transform(part))).join('');
}
const withoutStrings = expr => expr.split(/("(?:[^"]|"")*")/).filter((_, i) => i % 2 === 0).join(' ');

export function translateFormula(formula) {
  if (typeof formula !== 'string' || !formula.startsWith('=')) {
    return { source: formula, berkios: formula, status: 'value', executable: true, functions: [], diagnostics: [] };
  }
  const diagnostics = [];
  const reported = new Set();
  const report = (key, diagnostic) => { if (!reported.has(key)) { reported.add(key); diagnostics.push(diagnostic); } };

  // Excel utilise le point-virgule comme séparateur dans certaines langues.
  let expr = outsideStrings(formula.slice(1), part => part.replace(/;/g, ','));
  const functions = new Set();
  expr = outsideStrings(expr, part => part.replace(/\b([A-Za-z_][A-Za-z0-9_.]*)\s*\(/g, (all, name) => {
    const upper = name.toUpperCase();
    functions.add(upper);
    const fr = frenchName(upper);
    if (fr) return `${fr}(`;
    const known = KNOWN_UNSUPPORTED.get(upper);
    report(`fn:${upper}`, known
      ? { code: 'FORMULA_FUNCTION_UNSUPPORTED', function: name, reason: 'known-not-executable', message: `Fonction Excel reconnue mais non exécutable par le runtime BERKIOS : ${name} (${known}).` }
      : { code: 'FORMULA_FUNCTION_UNSUPPORTED', function: name, reason: 'unknown-function', message: `Fonction Excel non reconnue : ${name}` });
    return `${name}(`;
  }));
  // Opérateurs de comparaison et concaténation (hors chaînes de texte).
  expr = outsideStrings(expr, part => part.replace(/<>/g, '!=').replace(/(?<![<>=!])=(?!=)/g, '==').replace(/&/g, ' + '));

  // Références structurées ou valeurs d'erreur littérales : à vérifier. Les préfixes de classeur externe
  // ([1]Feuil1!, '[Livre.xlsx]Feuil1'!) sont pris en charge par l'analyseur et ne sont donc plus signalés ici.
  const code = withoutStrings(formula.slice(1))
    .replace(/'(?:[^']|'')*\[[^\]]+\](?:[^']|'')*'!/g, ' ')
    .replace(/\[[^\]]+\][A-Za-z_À-￿]?[A-Za-z0-9_.À-￿]*!/g, ' ');
  if (/\[[^\]]*\]/.test(code) || /#/.test(code)) {
    report('special', { code: 'FORMULA_SPECIAL_REFERENCE', message: 'Référence structurée ou valeur d’erreur à vérifier.' });
  }
  // Une formule que l'analyseur ne comprend pas ne sera jamais recalculée par approximation.
  let syntaxOk = true;
  let externalWorkbooks = [];
  try {
    const ast = parseFormula(formula);
    for (const name of collectFunctionNames(ast)) functions.add(name);
    externalWorkbooks = externalBooksInAst(ast, walk);
  } catch (error) {
    syntaxOk = false;
    report('syntax', { code: 'FORMULA_SYNTAX', message: `Formule non analysable : ${error.message}` });
  }
  const names = [...functions].sort();
  // Une valeur d'erreur littérale (#REF!) reste calculable (le résultat est cette erreur) ; une référence structurée ne l'est pas.
  const executable = syntaxOk && names.every(name => Boolean(getFunction(name)));
  return { source: formula, berkios: expr, status: diagnostics.length ? 'needs_review' : 'translated', executable, functions: names, ...(externalWorkbooks.length ? { externalWorkbooks } : {}), diagnostics };
}

/** Fonctions Excel que le traducteur ET le moteur de calcul savent traiter (même source : le registre). */
export const supportedExcelFunctions = executableFunctionNames();
