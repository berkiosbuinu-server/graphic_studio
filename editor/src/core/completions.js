// Complétion : mots-clés, extraits de code et commandes système du registre BERKIOS.
import { SYSTEM_COMMAND_REGISTRY } from "./compiler.js";
import { codeKeywords } from "./highlight.js";
import { coreTemplate } from "./templates.js";

const CORE_SNIPPETS = {
  fr: [["fonction", "fonction nom(a: Int) -> Int\n  retourner a\n"], ["si", "si condition\n  afficher \"oui\"\nsinon\n  afficher \"non\"\n"], ["pour", "pour x dans liste\n  afficher x\n"], ["essayer", "essayer\n  afficher 1\ncapturer erreur\n  afficher erreur\n"]],
  en: [["fn", "fn name(a: Int) -> Int\n  return a\n"], ["if", "if condition\n  print \"yes\"\nelse\n  print \"no\"\n"], ["for", "for x in list\n  print x\n"], ["try", "try\n  print 1\ncatch error\n  print error\n"]],
  es: [["funcion", "funcion nombre(a: Int) -> Int\n  retornar a\n"], ["si", "si condicion\n  mostrar \"si\"\nsino\n  mostrar \"no\"\n"], ["para", "para x en lista\n  mostrar x\n"], ["intentar", "intentar\n  mostrar 1\ncapturar error\n  mostrar error\n"]],
  sw: [["kazi", "kazi jina(a: Int) -> Int\n  rudisha a\n"], ["ikiwa", "ikiwa sharti\n  onyesha \"ndio\"\nvinginevyo\n  onyesha \"hapana\"\n"], ["kwa", "kwa x ndani orodha\n  onyesha x\n"], ["jaribu", "jaribu\n  onyesha 1\nkamata kosa\n  onyesha kosa\n"]],
};

const registryItems = (language) => SYSTEM_COMMAND_REGISTRY.commands.map((c) => ({
  label: c.id, kind: "commande", detail: c.labels?.[language] ?? c.labels?.fr ?? "",
  insert: `commande_systeme("${c.id}"${c.parameters.map((p) => `, ${p.name}`).join("")})`, bridge: c.execution === "bridge",
}));

/** Mot en cours de frappe avant le curseur. */
export const wordBefore = (line, col) => /[\p{L}\p{N}_-]*$/u.exec(line.slice(0, col))?.[0] ?? "";

/** Propositions pour le préfixe `prefix`, triées (préfixe exact d'abord). */
export function complete({ engine, language = "fr", prefix, limit = 12 }) {
  const p = String(prefix).toLocaleLowerCase();
  if (!p) return [];
  const items = [];
  if (engine === "core") {
    for (const [label, insert] of CORE_SNIPPETS[language] ?? CORE_SNIPPETS.fr) items.push({ label, kind: "extrait", detail: "bloc de code", insert });
    items.push(...registryItems(language));
  } else {
    for (const w of codeKeywords(language)) items.push({ label: w, kind: "mot-clé", detail: "", insert: w });
  }
  return items.filter((i) => i.label.toLocaleLowerCase().startsWith(p) && i.label.toLocaleLowerCase() !== p)
    .sort((a, b) => a.label.length - b.label.length || a.label.localeCompare(b.label)).slice(0, limit);
}
export { coreTemplate };
