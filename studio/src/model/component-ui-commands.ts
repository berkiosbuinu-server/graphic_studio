// BERKIOS CODE v0.7.307 — « Composants par code » : boucle de cartes et création de composants (panneau, label, bouton, champ…).
//
//   cartes "usr" pour "$i" de 1 a "$total" colonnes 4 largeur 265 hauteur 190 espace 20 x 40 y 262
//     liste-element "$noms" "$i" "$nom"
//     panneau "fond" 0 0 265 190 fond "#ffffff" bord "#e3e7ef" rayon 12
//     label "nom" 16 14 233 26 "{$nom}" taille 17 gras
//     bouton "mod" 16 142 72 34 "Modifier" fond "#3b5bdb" couleur "#ffffff" clic u_editer "{$i}"
//
// Le corps est exécuté une fois par carte. Les composants créés sont TEMPORAIRES (jamais enregistrés dans le projet) ; ils portent le nom
// « groupe_numéro_nom » (« usr_3_nom »), donc `set "usr_3_nom" "…"`, `masquer`, `couleur`… fonctionnent comme sur un composant posé dans le Studio.
// Relancer « cartes » avec le même groupe remplace les cartes précédentes : il n'y a pas à les effacer.
import type { CommandContext, CommandDef } from "./component-script-commands.ts";
import {
  BUILDABLE_TYPES, DEFAULT_MAX_CARDS, MAX_CARDS, MAX_COORD, TYPE_ALIASES, cardPosition, cardWidgetName, defaultBuiltStyle, freezeToken, handlerSource, isBuildableType, isColor,
  isOptionWord, isValidName, normalizeKeyword, parseAlign, parseBool, parseCardsHeader, parseOptions, type BuildableType, type BuiltWidget, type CardContext,
} from "./component-builder.ts";
import { listItems, setLoopItem } from "./sql-engine.ts";

/** Méthodes facultatives de l'hôte pour les composants créés par code (le Studio et l'application Flutter les fournissent). */
export interface BuilderHost {
  spawn?(widget: BuiltWidget): void;
  despawn?(match: { group?: string; name?: string }): number;
  spawnCommit?(): void;
  /** Posé par « cartes » sur l'hôte du corps de la boucle. */
  card?: CardContext;
}
const builder = (c: CommandContext): BuilderHost & CommandContext["host"] => c.host as BuilderHost & CommandContext["host"];
const def = (id: string, names: string[], usage: string, summary: string, run: CommandDef["run"]): CommandDef => ({ id, names, category: "Composants par code", usage, summary, run });

const splitCsv = (text: string): string[] => text.split(",").map((s) => s.trim()).filter((s) => s !== "");
function requireHost(c: CommandContext): BuilderHost & CommandContext["host"] {
  const host = builder(c);
  if (!host.spawn || !host.despawn) c.fail("La création de composants par code n'est pas prise en charge ici (aperçu du Studio et applications Flutter seulement).");
  return host;
}
function inRange(c: CommandContext, value: number, min: number, max: number, label: string): number {
  if (!(value >= min && value <= max)) c.fail(`${label} : une valeur de ${min} à ${max} est attendue (reçu ${value}).`);
  return value;
}

// ───────────────────────── cartes ─────────────────────────
function runCards(c: CommandContext): Promise<void> | void {
  const host = requireHost(c);
  const header = parseCardsHeader(c.args, c.quoted);
  if (typeof header === "string") return c.fail(header);
  if (!c.body?.length) return c.fail("Ajoutez le corps de la carte : des commandes en retrait sous « cartes … » (panneau, label, bouton…).");
  if (host.card) return c.fail("Une boucle « cartes » ne peut pas contenir une autre boucle « cartes ».");
  const group = c.args[header.group];
  const opt = (key: string, fallback: number, min: number, max: number, label: string): number => {
    const at = header.options.get(key);
    return at === undefined ? fallback : inRange(c, c.number(at, label), min, max, label);
  };
  const columns = Math.trunc(opt("columns", 1, 1, 50, "colonnes"));
  const width = opt("width", 240, 1, MAX_COORD, "largeur");
  const height = opt("height", 160, 1, MAX_COORD, "hauteur");
  const gap = opt("gap", 16, 0, MAX_COORD, "espace");
  const gapX = opt("gapX", gap, 0, MAX_COORD, "espace-x");
  const gapY = opt("gapY", gap, 0, MAX_COORD, "espace-y");
  const x = opt("x", 0, -MAX_COORD, MAX_COORD, "x");
  const y = opt("y", 0, -MAX_COORD, MAX_COORD, "y");
  const max = Math.trunc(opt("max", DEFAULT_MAX_CARDS, 1, MAX_CARDS, "max"));
  const variable = c.args[header.variable];
  const indexVariable = header.options.has("index") ? c.args[header.options.get("index")!] : "";

  // Éléments à parcourir : numéros « de … a … » ou éléments d'une liste (le nom de la carte porte alors la position 1, 2, 3…).
  let items: { value: string; number: number }[];
  if (header.mode === "range") {
    const from = Math.trunc(c.number(header.from, "début")); const to = Math.trunc(c.number(header.to, "fin"));
    const count = Math.max(0, to - from + 1);
    if (count > max) return c.fail(`Trop de cartes : ${count} demandées, ${max} au maximum (option « max », limite absolue ${MAX_CARDS}).`);
    items = Array.from({ length: count }, (_, k) => ({ value: String(from + k), number: from + k }));
  } else {
    const list = listItems(c.value(header.list));
    if (list.length > max) return c.fail(`Trop de cartes : ${list.length} éléments, ${max} au maximum (option « max », limite absolue ${MAX_CARDS}).`);
    items = list.map((value, k) => ({ value, number: k + 1 }));
  }
  const baseVariables = [variable, ...(indexVariable ? [indexVariable] : [])];
  let fields: string[] = [];

  host.despawn!({ group });
  const finish = () => host.spawnCommit?.();
  const step = (k: number): Promise<void> | void => {
    for (; k < items.length; k++) {
      fields = setLoopItem((n, v) => host.set(n, v), variable, items[k].value, fields);
      if (indexVariable) host.set(indexVariable, String(items[k].number));
      const loopVariables = new Set([...baseVariables, ...fields.map((f) => `${variable}.${f}`)]);
      const at = cardPosition(k, { x, y, width, height, columns, gapX, gapY });
      const card: CardContext = { group, index: items[k].number, x: at.x, y: at.y, variables: loopVariables };
      const wait = c.runBody({ card });
      if (wait) { const next = k + 1; return wait.then(() => step(next)); }
    }
  };
  try {
    const wait = step(0);
    if (wait) return wait.then(finish, (error) => { finish(); throw error; });
  } catch (error) { finish(); throw error; }
  finish();
}

function runCardsClear(c: CommandContext): void {
  const host = requireHost(c); c.need(1);
  const group = c.args[0];
  if (!isValidName(group)) c.fail(`Nom de boucle invalide « ${group} ».`);
  host.despawn!({ group }); host.spawnCommit?.();
}

// ───────────────────────── composants ─────────────────────────
/**
 * Crée un composant : nom x y largeur hauteur ["texte"] [options…] [clic commande …].
 * `base` = nombre d'arguments avant le nom (1 pour « composant "type" … »).
 */
function runComponent(c: CommandContext, type: BuildableType, base: number, usage: string): void {
  const host = requireHost(c);
  c.need(base + 5);
  if (!isBuildableType(type)) c.fail(`Type de composant inconnu « ${type} » (${BUILDABLE_TYPES.join(", ")}).`);
  const local = c.text(base);
  if (!isValidName(local)) c.fail(`Nom de composant invalide « ${local} » : lettres, chiffres, _ et - (64 caractères au plus).`);
  const card = host.card;
  const name = card ? cardWidgetName(card.group, card.index, local) : local;
  const x = inRange(c, c.number(base + 1, "x"), -MAX_COORD, MAX_COORD, "x") + (card?.x ?? 0);
  const y = inRange(c, c.number(base + 2, "y"), -MAX_COORD, MAX_COORD, "y") + (card?.y ?? 0);
  const width = inRange(c, c.number(base + 3, "largeur"), 1, MAX_COORD, "largeur");
  const height = inRange(c, c.number(base + 4, "hauteur"), 1, MAX_COORD, "hauteur");
  // Texte facultatif : un mot entre guillemets, ou un mot qui n'est pas une option.
  let next = base + 5;
  let text = "";
  if (c.args[next] !== undefined && (c.quoted[next] || !isOptionWord(c.args[next]))) { text = c.text(next); next++; }
  const parsed = parseOptions(c.args, c.quoted, next);
  if (typeof parsed === "string") return c.fail(`${parsed} Syntaxe : ${usage}`);
  const at = (key: string) => parsed.values.get(key);

  const style = defaultBuiltStyle(type);
  const color = (key: string, label: string): string | undefined => {
    const i = at(key); if (i === undefined) return undefined;
    const v = c.value(i).trim();
    if (!isColor(v)) c.fail(`${label} : couleur invalide « ${v} » (ex. #3b5bdb, red, transparent ou rgba(0,0,0,0.5)).`);
    return v;
  };
  const background = color("background", "fond"); if (background !== undefined) style.background = background;
  const textColor = color("color", "couleur"); if (textColor !== undefined) style.color = textColor;
  const border = color("border", "bord"); if (border !== undefined) { style.borderColor = border; if (style.borderWidth === 0) style.borderWidth = 1; }
  if (at("borderWidth") !== undefined) style.borderWidth = inRange(c, c.number(at("borderWidth")!, "epaisseur"), 0, 50, "epaisseur");
  if (at("radius") !== undefined) style.radius = inRange(c, c.number(at("radius")!, "rayon"), 0, 1000, "rayon");
  if (at("fontSize") !== undefined) style.fontSize = inRange(c, c.number(at("fontSize")!, "taille"), 6, 200, "taille");
  if (at("bold") !== undefined) style.fontWeight = "bold";
  if (at("align") !== undefined) {
    const a = parseAlign(c.value(at("align")!));
    if (!a) c.fail(`alignement : « gauche », « centre » ou « droite » attendu (reçu « ${c.value(at("align")!)} »).`);
    style.align = a!;
  }
  let visible = true;
  if (at("visible") !== undefined) {
    const b = parseBool(c.value(at("visible")!));
    if (b === null) c.fail(`visible : « oui » ou « non » attendu (reçu « ${c.value(at("visible")!)} »).`);
    visible = b!;
  }
  const widget: BuiltWidget = { id: name, type, name, text, x, y, width, height, visible, locked: false, style, dynamicGroup: card?.group ?? "" };
  if (at("options") !== undefined) widget.options = splitCsv(c.value(at("options")!));
  if (parsed.event) {
    const first = c.args[parsed.event.at];
    if (c.quoted[parsed.event.at] || !c.knownCommand(first)) c.fail(`Commande inconnue après « ${parsed.event.kind === "click" ? "clic" : "changement"} » : « ${first} ». Écrivez une commande ou le nom d'une fonction.`);
    const read = (variable: string): string | null => (c.host.has(variable) ? c.host.get(variable) : null);
    const tokens = c.args.slice(parsed.event.at).map((t, k) => freezeToken(t, Boolean(c.quoted[parsed.event!.at + k]), read, card?.variables ?? new Set<string>()));
    widget.script = { language: "fr", source: handlerSource(parsed.event.kind, tokens), target: name };
  }
  host.spawn!(widget);
  if (!card) host.spawnCommit?.();
}

function runGenericComponent(c: CommandContext): void {
  requireHost(c); c.need(6);
  const word = normalizeKeyword(c.value(0));
  const type = Object.hasOwn(TYPE_ALIASES, word) ? TYPE_ALIASES[word] : undefined;
  if (!type) return c.fail(`Type de composant inconnu « ${c.value(0)} » (${BUILDABLE_TYPES.join(", ")}, ou panneau, bouton, champ…).`);
  runComponent(c, type, 1, 'composant "type" "nom" x y largeur hauteur ["texte"] [options] [clic commande …]');
}

function runRemove(c: CommandContext): void {
  const host = requireHost(c); c.need(1);
  const name = c.text(0);
  const removed = host.despawn!({ name });
  if (removed === 0) c.fail(`Aucun composant créé par code ne s'appelle « ${name} » (seuls les composants créés par code peuvent être supprimés).`);
  host.spawnCommit?.();
}

const OPTIONS_HELP = '[fond "#fff"] [couleur "#000"] [bord "#ccc"] [epaisseur 1] [rayon 12] [taille 14] [gras] [alignement centre] [visible non] [clic commande …]';
const sugar = (id: string, names: string[], type: BuildableType, withText: boolean, summary: string, extra = ""): CommandDef => {
  const head = names[0];
  const usage = `${head} "nom" x y largeur hauteur ${withText ? '["texte"] ' : ""}${extra}${OPTIONS_HELP}`;
  return def(id, names, usage, summary, (c) => runComponent(c, type, 0, usage));
};

export const UI_COMMANDS: CommandDef[] = [
  def("cards", ["cartes", "cards"],
    'cartes "groupe" pour "$i" de 1 a "$total" [colonnes 4] [largeur 265] [hauteur 190] [espace 20] [x 40] [y 262] [max 200]  (puis le corps de la carte en retrait)',
    "Boucle de cartes : exécute le corps une fois par carte et range les cartes en grille. Les composants créés dans le corps (panneau, label, bouton…) ont des coordonnées relatives à la carte et s'appellent « groupe_numéro_nom ». Relancer la boucle remplace les cartes. Aussi : cartes \"groupe\" pour \"$element\" dans \"$liste\" [indice \"$i\"] …",
    runCards),
  def("cards-clear", ["cartes-supprimer", "cards-clear"], 'cartes-supprimer "groupe"', "Supprime toutes les cartes créées par une boucle « cartes » (tous les composants du groupe).", runCardsClear),
  def("ui-component", ["composant", "component"], 'composant "type" "nom" x y largeur hauteur ["texte"] [options] [clic commande …]',
    `Crée un composant par code (type : ${BUILDABLE_TYPES.join(", ")}). Hors boucle, les coordonnées sont celles de l'interface ; il reste jusqu'à composant-supprimer. Recréer le même nom le remplace.`, runGenericComponent),
  sugar("ui-panel", ["panneau", "panel"], "panel", false, "Crée un panneau (fond de carte, bloc, zone de regroupement)."),
  sugar("ui-label", ["label", "etiquette"], "label", true, "Crée un label (texte affiché)."),
  sugar("ui-button", ["bouton", "button"], "button", true, "Crée un bouton ; « clic commande … » est exécutée au clic. Un {$variable} du clic est figé à la création de la carte."),
  sugar("ui-field", ["champ", "field"], "input", true, "Crée un champ de saisie (le texte est l'indication affichée quand il est vide)."),
  sugar("ui-checkbox", ["case-a-cocher", "checkbox"], "checkbox", true, "Crée une case à cocher."),
  sugar("ui-switch", ["interrupteur", "switch"], "switch", true, "Crée un interrupteur."),
  sugar("ui-dropdown", ["liste-deroulante", "dropdown"], "dropdown", true, "Crée une liste déroulante ; ses choix viennent de l'option « options \"a,b,c\" ».", '[options "a,b,c"] '),
  sugar("ui-slider", ["curseur", "slider"], "slider", true, "Crée un curseur."),
  def("ui-remove", ["composant-supprimer", "component-remove"], 'composant-supprimer "nom"', "Supprime un composant créé par code (les composants posés dans le Studio ne peuvent pas être supprimés par le code).", runRemove),
];
