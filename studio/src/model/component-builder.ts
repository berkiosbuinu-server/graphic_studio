// BERKIOS CODE v0.7.307 — composants créés par code : boucle de cartes (« cartes ») et commandes panneau, label, bouton, champ…
// Module pur (sans DOM) : il analyse les options des commandes et fabrique le composant (objet JSON identique à un composant du projet).
// Le runtime Dart (bridge/runtime/berkios_script.dart) reproduit exactement ces règles ; les deux doivent évoluer ensemble.

/** Composant fabriqué par code : mêmes champs qu'un composant du projet + `dynamicGroup` (nom de la boucle de cartes, vide hors boucle). */
export interface BuiltWidget {
  id: string; type: string; name: string; text: string; x: number; y: number; width: number; height: number; visible: boolean; locked: false;
  style: { color: string; background: string; fontSize: number; fontWeight: "normal" | "bold"; align: "left" | "center" | "right"; radius: number; borderColor: string; borderWidth: number };
  options?: string[];
  script?: { language: string; source: string; target: string };
  dynamicGroup: string;
}

/** Carte en cours de construction : posée par « cartes » sur l'hôte du corps de la boucle ; les composants créés dedans lui sont rattachés. */
export interface CardContext { group: string; index: number; x: number; y: number; variables: ReadonlySet<string> }

/** Types de composants créables par code (nom du type dans le projet). `composant "type" …` accepte ces types. */
export const BUILDABLE_TYPES = ["panel", "label", "button", "input", "checkbox", "switch", "dropdown", "select", "slider", "radio", "kpi"] as const;
export type BuildableType = (typeof BUILDABLE_TYPES)[number];
export function isBuildableType(value: string): value is BuildableType { return (BUILDABLE_TYPES as readonly string[]).includes(value); }

/** Alias français / anglais d'un type (« panneau », « bouton »…) vers le type du projet. Les noms sont comparés sans accents ni majuscules. */
export const TYPE_ALIASES: Readonly<Record<string, BuildableType>> = {
  panneau: "panel", panel: "panel", cadre: "panel",
  label: "label", etiquette: "label", texte: "label",
  bouton: "button", button: "button",
  champ: "input", input: "input", saisie: "input",
  "case-a-cocher": "checkbox", checkbox: "checkbox", case: "checkbox",
  interrupteur: "switch", switch: "switch",
  "liste-deroulante": "dropdown", dropdown: "dropdown", select: "select",
  curseur: "slider", slider: "slider",
  radio: "radio", kpi: "kpi", indicateur: "kpi",
};

export const MAX_BUILT_WIDGETS = 5000;
export const MAX_CARDS = 500;
export const DEFAULT_MAX_CARDS = 200;
export const MAX_COORD = 20000;

const stripAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
export const normalizeKeyword = (s: string) => stripAccents(s.trim().toLocaleLowerCase("fr"));

/** Style par défaut d'un type : identique à defaultStyle() de project.ts (un composant créé par code ressemble à un composant posé dans le Studio). */
export function defaultBuiltStyle(type: string): BuiltWidget["style"] {
  const base: BuiltWidget["style"] = { color: "#182230", background: "transparent", fontSize: 14, fontWeight: "normal", align: "left", radius: 0, borderColor: "#cbd5e1", borderWidth: 0 };
  switch (type) {
    case "label": return { ...base, fontSize: 20 };
    case "button": return { ...base, color: "#ffffff", background: "#2563eb", fontWeight: "bold", align: "center", radius: 10 };
    case "input": return { ...base, background: "#ffffff", color: "#475467", radius: 8, borderWidth: 1 };
    case "dropdown": case "select": return { ...base, background: "#ffffff", color: "#475467", radius: 8, borderWidth: 1 };
    case "kpi": return { ...base, background: "#ffffff", radius: 10, borderWidth: 1 };
    case "panel": return { ...base, background: "#f1f5f9", radius: 12, borderWidth: 1, borderColor: "#e2e8f0" };
    default: return base;
  }
}

// ───────────────────────── options « mot valeur » ─────────────────────────
/** Mot-clé d'option (forme normalisée) → option canonique. */
const OPTION_WORDS: Readonly<Record<string, string>> = {
  fond: "background", background: "background",
  couleur: "color", color: "color",
  bord: "border", border: "border", contour: "border",
  epaisseur: "borderWidth", "border-width": "borderWidth",
  rayon: "radius", radius: "radius",
  taille: "fontSize", size: "fontSize", "font-size": "fontSize",
  gras: "bold", bold: "bold",
  alignement: "align", align: "align",
  options: "options",
  visible: "visible",
  clic: "click", click: "click",
  changement: "change", change: "change",
};
/** Options sans valeur (drapeaux). */
const FLAG_OPTIONS = new Set(["bold"]);
/** Options qui terminent la ligne : tout ce qui suit est la commande exécutée à l'événement. */
export const EVENT_OPTIONS: Readonly<Record<string, "click" | "change">> = { click: "click", change: "change" };

export function isOptionWord(text: string): boolean { return Object.hasOwn(OPTION_WORDS, normalizeKeyword(text)); }

export interface ParsedOptions {
  /** Option canonique → index de son premier argument dans la ligne (les drapeaux : index du mot-clé lui-même). */
  values: Map<string, number>;
  /** Événement terminal (« clic », « changement ») : index de la première commande imbriquée. */
  event?: { kind: "click" | "change"; at: number };
}

/** Lit les options à partir de `from` : « mot valeur » (ou « gras » seul), sauf « clic commande … » qui prend le reste de la ligne. Retourne un message d'erreur sinon. */
export function parseOptions(args: readonly string[], quoted: readonly boolean[], from: number): ParsedOptions | string {
  const values = new Map<string, number>();
  let event: ParsedOptions["event"];
  for (let i = from; i < args.length; i++) {
    const word = normalizeKeyword(args[i]);
    const canonical = quoted[i] ? undefined : OPTION_WORDS[word];
    if (!canonical) return `Option inconnue « ${args[i]} » (fond, couleur, bord, epaisseur, rayon, taille, gras, alignement, options, visible, clic, changement).`;
    if (canonical === "click" || canonical === "change") {
      if (args[i + 1] === undefined) return `Après « ${args[i]} », écrivez la commande à exécuter (ex. ${args[i]} u_editer "{$i}").`;
      event = { kind: EVENT_OPTIONS[canonical], at: i + 1 };
      break;
    }
    if (values.has(canonical)) return `L'option « ${args[i]} » est donnée deux fois.`;
    if (FLAG_OPTIONS.has(canonical)) { values.set(canonical, i); continue; }
    if (args[i + 1] === undefined) return `L'option « ${args[i]} » attend une valeur.`;
    values.set(canonical, i + 1); i++;
  }
  return { values, event };
}

const COLOR = /^(#[0-9a-f]{3,8}|[a-z]{3,20}|transparent|rgba?\([0-9 ,.%]+\))$/i;
export function isColor(text: string): boolean { return COLOR.test(text.trim()); }
const YES = new Set(["oui", "true", "vrai", "yes", "1"]);
const NO = new Set(["non", "false", "faux", "no", "0"]);
export function parseBool(text: string): boolean | null { const t = normalizeKeyword(text); return YES.has(t) ? true : NO.has(t) ? false : null; }
const ALIGNS: Readonly<Record<string, "left" | "center" | "right">> = { gauche: "left", left: "left", centre: "center", center: "center", droite: "right", right: "right" };
export function parseAlign(text: string): "left" | "center" | "right" | null { return ALIGNS[normalizeKeyword(text)] ?? null; }

/** Nom d'un composant ou d'une boucle : lettres, chiffres, _ et - (64 caractères au plus). */
const NAME = /^[\p{L}\p{N}_-]{1,64}$/u;
export function isValidName(text: string): boolean { return NAME.test(text); }

// ───────────────────────── boucle « cartes » ─────────────────────────
/** Mots de l'en-tête : cartes "groupe" pour "$i" de 1 a "$total" …  /  cartes "groupe" pour "$nom" dans "$liste" [indice "$i"] … */
const FOR_WORDS = new Set(["pour", "for"]);
const FROM_WORDS = new Set(["de", "from"]);
const TO_WORDS = new Set(["a", "to", "jusqua", "jusqu'a"]);
const IN_WORDS = new Set(["dans", "in"]);
/** Options propres à l'en-tête (la position des cartes dans la grille). */
const CARD_OPTION_WORDS: Readonly<Record<string, string>> = {
  colonnes: "columns", columns: "columns", largeur: "width", width: "width", hauteur: "height", height: "height",
  espace: "gap", gap: "gap", "espace-x": "gapX", "gap-x": "gapX", "espace-y": "gapY", "gap-y": "gapY",
  x: "x", y: "y", max: "max", maximum: "max", indice: "index", index: "index",
};

export interface CardsHeader {
  group: number; variable: number; mode: "range" | "list";
  /** Mode « range » : index des valeurs début et fin. Mode « list » : index de la liste. */
  from: number; to: number; list: number;
  /** Option canonique → index de sa valeur. */
  options: Map<string, number>;
}

/** Analyse l'en-tête d'une boucle de cartes (arguments après le mot « cartes »). Retourne un message d'erreur si la syntaxe est incorrecte. */
export function parseCardsHeader(args: readonly string[], quoted: readonly boolean[]): CardsHeader | string {
  const usage = 'Syntaxe : cartes "groupe" pour "$i" de 1 a "$total" [colonnes 4] [largeur 265] [hauteur 190] [espace 20] [x 40] [y 262]  — ou — cartes "groupe" pour "$element" dans "$liste" [indice "$i"] …, puis le corps de la carte en retrait.';
  const word = (i: number) => (args[i] !== undefined && !quoted[i] ? normalizeKeyword(args[i]) : "");
  if (args.length < 5 || !FOR_WORDS.has(word(1))) return usage;
  if (!isValidName(args[0])) return `Nom de boucle invalide « ${args[0]} » : lettres, chiffres, _ et - (64 caractères au plus).`;
  if (!/^\$[\p{L}_][\p{L}\p{N}_]*$/u.test(args[2])) return `La variable de boucle doit commencer par $ (ex. "$i"), reçu « ${args[2]} ».`;
  let next: number; let mode: "range" | "list"; let from = -1; let to = -1; let list = -1;
  if (FROM_WORDS.has(word(3))) {
    if (args.length < 6 || !TO_WORDS.has(word(5))) return usage;
    mode = "range"; from = 4; to = 6; next = 7;
    if (args[to] === undefined) return usage;
  } else if (IN_WORDS.has(word(3))) { mode = "list"; list = 4; next = 5; } else return usage;
  const options = new Map<string, number>();
  for (let i = next; i < args.length; i++) {
    const key = quoted[i] ? undefined : CARD_OPTION_WORDS[normalizeKeyword(args[i])];
    if (!key) return `Option inconnue « ${args[i]} » dans l'en-tête (colonnes, largeur, hauteur, espace, espace-x, espace-y, x, y, max, indice).`;
    if (args[i + 1] === undefined) return `L'option « ${args[i]} » attend une valeur.`;
    if (options.has(key)) return `L'option « ${args[i]} » est donnée deux fois.`;
    if (key === "index" && !/^\$[\p{L}_][\p{L}\p{N}_]*$/u.test(args[i + 1])) return `« indice » attend une variable commençant par $ (ex. indice "$i"), reçu « ${args[i + 1]} ».`;
    options.set(key, i + 1); i++;
  }
  if (mode === "range" && options.has("index")) return "« indice » ne sert que pour une boucle « dans » une liste (avec « de … a … », la variable de boucle est déjà le numéro).";
  return { group: 0, variable: 2, mode, from, to, list, options };
}

/** Position (coin haut gauche) de la carte n° `k` (0 = première) dans la grille. */
export function cardPosition(k: number, g: { x: number; y: number; width: number; height: number; columns: number; gapX: number; gapY: number }): { x: number; y: number } {
  const col = k % g.columns; const row = Math.floor(k / g.columns);
  return { x: g.x + col * (g.width + g.gapX), y: g.y + row * (g.height + g.gapY) };
}

/** Nom d'un composant dans une carte : « usr_3_nom » (groupe, numéro de la carte, nom donné dans le corps). */
export const cardWidgetName = (group: string, index: number, local: string) => `${group}_${index}_${local}`;

// ───────────────────────── gestionnaire d'événement ─────────────────────────
/** Écrit un mot comme dans le code source : entre guillemets (avec échappements) s'il l'était, tel quel sinon. */
export function serializeToken(text: string, quoted: boolean): string {
  if (!quoted) return text;
  return `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t")}"`;
}
/**
 * Fige à la création de la carte les valeurs qui lui sont propres : un « {$i} » du gestionnaire est remplacé par la valeur de $i à cet instant,
 * ainsi qu'un mot « $i » seul quand $i est une variable de la boucle. Les autres références (« $noms », « {f_nom} ») restent évaluées au clic.
 */
export function freezeToken(text: string, quoted: boolean, read: (variable: string) => string | null, loopVariables: ReadonlySet<string>): { text: string; quoted: boolean } {
  if (!quoted && loopVariables.has(text)) { const v = read(text); if (v !== null) return { text: v, quoted: true }; }
  const frozen = text.replace(/\{(\$[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)*)\}/gu, (whole, variable: string) => { const v = read(variable); return v === null ? whole : v; });
  return { text: frozen, quoted };
}
/** Code du composant : « quand clic » (ou « quand changement ») suivi de la commande, relu par l'interpréteur comme n'importe quel script. */
export function handlerSource(kind: "click" | "change", tokens: readonly { text: string; quoted: boolean }[]): string {
  return `quand ${kind === "click" ? "clic" : "changement"}\n  ${tokens.map((t) => serializeToken(t.text, t.quoted)).join(" ")}`;
}
