// Interpréteur BERKIOS CODE pour les scripts de composants (aperçu du Studio).
// Module pur (sans DOM) : le Studio fournit un « hôte » qui lit/écrit les composants.
// Aucun eval() / Function() : le code est analysé ligne par ligne puis exécuté commande par commande.

import { programming, pythonToScript } from "./programming-language.ts";
import { findLibraryCommand, type RegisteredCommand } from "./library-registry.ts";
import { EXTRA_COMMAND_BY_ID, EXTRA_COMMAND_INDEX, type CommandContext } from "./component-script-commands.ts";
import { collectInlinePython, isPythonClass, substituteBerkiosVariables } from "./python-inline.ts";
import { MESSAGE_TYPE_LIST, MessageSyntaxError, booleanWord, defaultMessageTitle, looksLikeTypedMessage, normalizeMessageParentheses, parseMessageArgs, resolveMessageType, type MessageBranch, type MessageSpec } from "./message-command.ts";
export { MESSAGE_TYPES, MESSAGE_TYPE_LIST, resolveMessageType, parseMessageArgs } from "./message-command.ts";
export { EXTRA_COMMANDS } from "./component-script-commands.ts";
import { resolveVideoAction } from "./video.ts";
import { parseCardsHeader, type BuiltWidget, type CardContext } from "./component-builder.ts";
export { MAX_BUILT_WIDGETS } from "./component-builder.ts";
export type { BuiltWidget, CardContext } from "./component-builder.ts";
export { VIDEO_ACTIONS, resolveVideoAction, isVideoRef, videoPropOf, formatVideoTime, reduceVideo, newVideoState, readVideoProp, VideoError } from "./video.ts";
export type { VideoAction, VideoState, VideoProp, VideoStatus } from "./video.ts";

export type ScriptEventName = "click" | "change" | "submit" | "load" | "focus" | "blur" | "close";
export type ScriptCommand =
  | "message" | "set" | "increment" | "decrement" | "show" | "hide" | "toggle" | "open"
  | "calculate" | "append" | "clear" | "backspace" | "evaluate" | "rotate" | "stop" | "if"
  | "move" | "advance" | "retreat" | "up" | "down" | "place"
  | "store" | "recall" | "return" | "goto" | "audio" | "video" | "request" | "extract" | "map"
  | "call" | "give" | "local" | "new" | "pdf" | "python";

/** Commande historique (ScriptCommand) ou commande ajoutée en v0.7.76 (identifiant de EXTRA_COMMANDS). */
export type ScriptCommandId = ScriptCommand | (string & {});
/** Fonction déclarée dans le code d'un composant : « fonction total prix quantite » + corps indenté. */
/** Champ d'une classe (« champ solde 0 », « prive champ code », « statique champ total 0 »). */
export interface ScriptField { name: string; line: number; /** Valeur initiale (texte brut + guillemets), vide si absente. */ value: string; quoted: boolean; visibility: "public" | "private" | "protected"; static: boolean; owner: string }
/** Classe déclarée dans le code : « classe Compte herite Base ». Les objets sont des références `obj:Classe#n` ; leurs champs s'écrivent `$objet.champ`. */
/** Propriété d'une classe : « propriete age » avec accesseurs « lire » et « ecrire valeur » (v0.7.303). */
export interface ScriptProperty { name: string; line: number; visibility: "public" | "private" | "protected"; getter: string | null; setter: string | null; owner: string; static: boolean; /** Dans une interface : accesseurs que les classes doivent offrir (un champ convient). */ contract?: { read: boolean; write: boolean } }
export interface ScriptClass { name: string; line: number; parent: string | null; abstract: boolean; fields: ScriptField[]; /** Interfaces implémentées (classe) ou étendues (interface), noms tels qu'écrits. */ interfaces: string[]; /** Vrai pour « interface Nom » : méthodes sans corps, jamais instanciée. */ isInterface: boolean; properties: ScriptProperty[] }
export interface ScriptFunction { name: string; line: number; params: string[];
  /** Méthode de classe : classe propriétaire, nom, genre, visibilité. `$self` est le premier paramètre d'une méthode d'instance. */
  owner?: string; method?: string; kind?: "method" | "static" | "constructor"; visibility?: "public" | "private" | "protected"; abstract?: boolean; /** Variables locales : paramètres + « local nom ». Restaurées à la fin de l'appel. */ locals: string[]; statements: ScriptStatement[] }
/** Table des fonctions d'un script, partagée par toutes ses instructions (aucune portée locale : les paramètres sont des variables $nom). */
export interface ScriptFunctionTable { byName: Map<string, ScriptFunction>; depth: number; /** Appels de fonctions depuis le début de l'exécution en cours (garde-fou contre les récursions folles). */ calls?: number; /** Classes (clé en minuscules). */ classes?: Map<string, ScriptClass>; /** Noms de méthodes déclarées (minuscules) : « $objet.nom » est un appel. */ methodNames?: Set<string> }
/** `variant` : type d'un message typé (« message.confirmer » → "confirm") ; absent pour « message » seul. */
export interface ScriptStatement { line: number; command: ScriptCommandId; args: string[]; quoted: boolean[]; functions?: ScriptFunctionTable; variant?: string; /** Commande à bloc (« cartes … ») : les commandes indentées qui la suivent. */ body?: ScriptStatement[] }
export interface ScriptDiagnostic { line: number; message: string }
export interface ScriptTimer { ms: number; statements: ScriptStatement[] }
export interface ParsedScript {
  handlers: Partial<Record<ScriptEventName, ScriptStatement[]>>;
  /** Commandes déclenchées par « quand touche espace » : clé = nom de touche normalisé (voir normalizeScriptKey). */
  keys: Record<string, ScriptStatement[]>;
  /** Commandes déclenchées par « quand touche-relachee bas » (touche relâchée) — v0.7.115. */
  keysUp: Record<string, ScriptStatement[]>;
  timers: ScriptTimer[];
  functions: ScriptFunctionTable;
  diagnostics: ScriptDiagnostic[];
}

export interface MessageDialogOptions {
  kind: "info" | "success" | "warning" | "error" | "confirm" | "ask";
  title: string;
  message: string;
  okLabel: string;
  /** null : un seul bouton (OK). */
  cancelLabel: string | null;
  danger: boolean;
  defaultValue: string;
}

/** Opération de dessin envoyée à un composant « canevas de jeu » (v0.7.115, bibliothèque MyGame). Les coordonnées sont en pixels du composant. */
export type CanvasOp =
  | { op: "clear"; color: string }
  | { op: "rect"; x: number; y: number; w: number; h: number; color: string; stroke: number }
  | { op: "line"; x1: number; y1: number; x2: number; y2: number; color: string; width: number }
  | { op: "circle"; x: number; y: number; r: number; color: string; stroke: number }
  | { op: "text"; x: number; y: number; text: string; size: number; color: string; align: "left" | "center" | "right" }
  | { op: "sprite"; x: number; y: number; rows: string[]; scale: number; color: string }
  | { op: "present" };

export interface ScriptHost {
  /** Vrai si la cible (id, nom ou libellé) désigne un composant du projet. */
  has(target: string): boolean;
  get(target: string): string;
  set(target: string, value: string): void;
  visibility(target: string, mode: "show" | "hide" | "toggle"): void;
  notify(message: string, kind?: "info" | "error" | "success" | "warning"): void;
  /**
   * Fenêtre de dialogue (modal) typée : message.modal, message.confirmer, message.demander, message.erreur … modal.
   * Résout { action: "ok" } (Oui / OK / Valider) ou { action: "cancel" } (Non / Annuler / fermeture) ; `value` porte la saisie de « demander ».
   * Absente : « confirmer » et « demander » retombent sur confirm / ask, les autres types sur un bandeau.
   */
  dialog?(options: MessageDialogOptions): Promise<{ action: "ok" | "cancel"; value?: string }>;
  open(target: string): void;
  /** Replie ou déplie la barre latérale de l’interface principale. */
  toggleSidebar?(): void;
  /** Thème de l'aperçu (commande « theme ») : pose « light » / « dark », suit le système ou bascule ; retourne le thème actif. */
  setTheme?(request: "light" | "dark" | "system" | "toggle"): "light" | "dark";
  /** Thème actif de l'aperçu (commande « theme-actuel »). */
  getTheme?(): "light" | "dark";
  /** Règle une propriété d'un bouton de bascule de thème (commande « theme-bouton »). Lève une Error si le composant ou la valeur est invalide. */
  configureThemeToggle?(ref: string, prop: string, value: string): void;
  styleLetters?(ref: string, positions: string, prop: string, value: string): void;
  textImage?(ref: string, prop: string, value: string): void;
  /** Arrête la minuterie en cours d'exécution (commande « arreter »). */
  stop?(): void;
  /** Déplace un composant de (dx, dy) pixels (commandes avancer, reculer, monter, descendre, deplacer). */
  move?(target: string, dx: number, dy: number): void;
  /** Requête HTTP GET (commande « requete ») : retourne le texte de la réponse. */
  request?(url: string): Promise<string>;
  /** Requête HTTP complète vers un serveur d'API (commande « api-appeler » après « api-serveur ») : méthode, en-têtes et corps libres. */
  fetchApi?(method: string, url: string, body: string, headers: Record<string, string>): Promise<{ status: number; headers: Record<string, string>; body: string }>;
  /** Commande « audio » : action = play | pause | toggle | stop | volume | seek | forward | back | source | loop. */
  audio?(action: string, value: string): void;
  /**
   * Commande « video » : action = play | pause | toggle | stop | volume | seek | forward | back | source | loop | speed | mute | fullscreen.
   * Les propriétés {video.temps}, {video.duree}, {video.progression}, {video.etat}, {video.volume}, {video.vitesse}, {video.titre}
   * sont lues par l'hôte dans has()/get() (voir model/video.ts : isVideoRef, videoPropOf, readVideoProp).
   */
  video?(action: string, value: string): void;
  /**
   * Commande « pdf » (bibliothèque pdfLab) : action = nouveau | titre | texte | tableau | … | apercu | imprimer | telecharger.
   * Retourne un texte pour les actions qui produisent une valeur (pages, apercu, generer). Voir docs/pdflab.md.
   */
  pdf?(action: string, args: string[]): string | void | Promise<string | void>;
  /** Exécute un bloc Python explicite via le Bridge local et retourne stdout/stderr. */
  python?(code: string): Promise<{ ok: boolean; stdout: string; stderr: string; error?: string; traceback?: string; widget_outputs?: Array<{ target: string; text: string; replace?: boolean }>; exports?: Record<string, string | number | boolean> }>;
  /** Va directement à une interface, sans empiler l'historique (commande « aller » : connexion, déconnexion, accueil…). */
  goto?(target: string): void;
  /** Accès SQL local (sql-lire, sql, sql-inserer) : mêmes commandes que le Bridge ; absent = « base indisponible ». */
  /**
   * v0.7.348 — « transaction … fin-transaction » : l'hôte ouvre une transaction, exécute `run` (le corps du bloc), puis valide ;
   * si `run` échoue (verifier, erreur SQL, erreur de script), il annule tout et relance l'erreur.
   */
  sqlTransaction?(run: () => Promise<void>): Promise<void>;
  sql?(command: "sql-lire" | "sql-requete-parametree" | "sql-executer" | "sql-inserer", args: unknown[]): Promise<{ rows?: Array<Record<string, unknown>>; changes?: number; lastInsertRowid?: number | string | bigint | null }>;
  /** Mémorise une valeur sous une clé (commande « stocker ») ; persiste d'une session à l'autre quand c'est possible. */
  store?(key: string, value: string): void;
  /** Relit une valeur mémorisée ; null si la clé n'existe pas (commande « lire »). */
  recall?(key: string): string | null;
  /** Place un composant à la position (x, y) en pixels (commande placer). */
  place?(target: string, x: number, y: number): void;
  // ── v0.7.76 : méthodes facultatives des nouvelles commandes ──
  /** Active ou désactive un composant (activer / desactiver). */
  enable?(target: string, enabled: boolean): void;
  /** Donne le focus à un champ (focaliser). */
  focus?(target: string): void;
  /** Change la couleur du texte ou du fond (couleur). */
  style?(target: string, prop: "color" | "background", value: string): void;
  /** Joue une animation standardisée (secousse, pulsation, fondu, rebond, rotation, zoom, glissement…). */
  animate?(target: string, kind: string): void;
  /** Copie un texte dans le presse-papiers. */
  clipboard?(text: string): Promise<void>;
  /** Opérations sur le répertoire de travail autorisé de l'application (ordinateur natif). */
  workspaceReadFile?(path: string): Promise<string>;
  workspaceWriteFile?(path: string, content: string): Promise<void>;
  workspaceListFolder?(path: string): Promise<string>;
  workspaceCreateFolder?(path: string): Promise<void>;
  workspaceDeleteFolder?(path: string): Promise<void>;
  authorizeExternalFolder?(): Promise<string>;
  readUrl?(url: string): Promise<string>;
  /** Enregistre un texte dans un fichier (telecharger). */
  download?(filename: string, content: string): void;
  /** Ouvre la boîte d'impression (imprimer). */
  print?(): void;
  /** Émet un signal sonore (bip). */
  beep?(frequency: number, ms: number): void;
  /** Question Oui/Non (confirmer). */
  confirm?(question: string): Promise<boolean>;
  /** Saisie de texte ; null si annulée (demander). */
  ask?(question: string, defaultValue: string): Promise<string | null>;
  /** Supprime une valeur mémorisée (oublier). */
  forget?(key: string): void;
  /** Message de journal (journal). */
  log?(message: string): void;
  /** Adaptateur hôte pour les commandes UI avancées. */
  uiCommand?(action: string, args: string[]): Promise<string | void> | string | void;
  /**
   * v0.7.245 — commandes « Classeur Excel » (cellule-*, table-*, feuille-*, application-*…). Point d'entrée unique : l'hôte reçoit une action
   * (« cell.write », « table.find », « sheet.activate »…) et des arguments déjà résolus en texte ; il retourne la valeur lue (ou rien).
   * Une action non prise en charge doit lever une erreur claire. Implémentation de référence : excel_engine/src/excel-script-host.mjs.
   */
  workbook?(action: string, args: string[]): Promise<string | void> | string | void;
  /**
   * v0.7.298 — commandes « Audio » (dire, note-jouer, son-jouer…) : parole, notes, mélodies et lecture de sons. L'hôte reçoit une action (« speak », « tone »,
   * « melody », « play », « pause »…) et des arguments déjà validés en texte ; il retourne la valeur lue (voix, position, état…). La lecture de fichiers
   * partage le lecteur de la commande « audio » (voir `audio` ci-dessus). Une action non prise en charge doit lever une erreur claire.
   */
  sound?(action: string, args: string[]): Promise<string | void> | string | void;
  /**
   * v0.7.307 — commandes « Tableau de données » (dt-colonnes, dt-remplir, dt-ajouter, dt-trier…). `target` est le composant DataTable ; l'hôte exécute l'opération
   * (voir runDataTableOp dans model/datatable.ts), redessine le tableau et retourne la valeur lue (sélection, total, export…). Une erreur de données lève une DataTableError.
   */
  datatable?(target: string, op: string, args: string[]): string | void;
  /**
   * v0.7.309 — commandes « Sélecteur de date » (dp-definir, dp-lire, dp-plage, dp-limites…). `target` est le composant DatePicker ; l'hôte exécute l'opération
   * (voir runDatePickerOp dans model/datepicker.ts), redessine le sélecteur et retourne la valeur lue. Une erreur de données lève une DatePickerError.
   */
  datepicker?(target: string, op: string, args: string[]): string | void;
  /** Dessine sur un canevas de jeu (commandes canevas-*). Les opérations s'accumulent dans un tampon ; « present » l'affiche d'un coup. */
  canvas?(target: string, op: CanvasOp): void;
  /**
   * v0.7.307 — composants créés par code (commandes cartes, panneau, label, bouton, champ…). `spawn` ajoute (ou remplace, même nom) un composant TEMPORAIRE :
   * il n'est jamais enregistré dans le projet et a les mêmes champs qu'un composant du projet. `despawn` supprime par groupe de cartes ou par nom et retourne
   * le nombre de composants supprimés. `spawnCommit` redessine l'interface une seule fois après une série de créations.
   */
  spawn?(widget: BuiltWidget): void;
  despawn?(match: { group?: string; name?: string }): number;
  spawnCommit?(): void;
  /** Carte en cours de construction (posée par « cartes » sur l'hôte du corps de la boucle). */
  card?: CardContext;
}

/** Levée par la commande « quitter » : interrompt l'événement en cours sans erreur. */
class ScriptReturn extends Error {}
/** Erreur déjà notifiée à l'hôte (échec dans le corps d'une fonction) : l'appelant s'arrête sans la notifier de nouveau. */
class ScriptReported extends Error {}

export class ScriptError extends Error {
  line: number;
  constructor(message: string, line: number) { super(message); this.line = line; }
}

export const SCRIPT_COMMAND_ALIASES: Record<string, ScriptCommand> = {
  message: "message", "afficher-message": "message", messsage: "message",
  set: "set", valeur: "set", definir: "set", "définir": "set",
  increment: "increment", incrementer: "increment", "incrémenter": "increment",
  decrement: "decrement", decrementer: "decrement", "décrémenter": "decrement",
  show: "show", afficher: "show",
  hide: "hide", masquer: "hide",
  toggle: "toggle", basculer: "toggle",
  open: "open", ouvrir: "open",
  calculate: "calculate", calculer: "calculate",
  append: "append", ajouter: "append",
  clear: "clear", effacer: "clear", vider: "clear",
  backspace: "backspace", retirer: "backspace", "supprimer-dernier": "backspace",
  evaluate: "evaluate", evaluer: "evaluate", "évaluer": "evaluate",
  rotate: "rotate", circuler: "rotate", "faire-circuler": "rotate",
  stop: "stop", arreter: "stop", "arrêter": "stop",
  if: "if", si: "if",
  move: "move", deplacer: "move", "déplacer": "move",
  advance: "advance", avancer: "advance",
  retreat: "retreat", reculer: "retreat",
  up: "up", monter: "up",
  down: "down", descendre: "down",
  place: "place", placer: "place", positionner: "place",
  store: "store", stocker: "store", memoriser: "store", "mémoriser": "store",
  recall: "recall", lire: "recall", read: "recall",
  return: "return", quitter: "return",
  audio: "audio", son: "audio",
  video: "video", "vidéo": "video",
  pdf: "pdf", pdflab: "pdf",
  request: "request", requete: "request", "requête": "request", http: "request", fetch: "request",
  extract: "extract", extraire: "extract", json: "extract",
  map: "map", associer: "map",
  goto: "goto", aller: "goto", go: "goto", naviguer: "goto",
  python: "python", py: "python", python3: "python",
  call: "call", appeler: "call",
  new: "new", nouveau: "new", instancier: "new",
  local: "local", locale: "local",
  give: "give", renvoyer: "give", "rendre": "give",
};

/** Commandes de contrôle : leur commande imbriquée ne peut pas être elle-même une commande de contrôle. */
const CONTROL_COMMANDS = new Set<string>(["if", "unless", "repeat", "cards", "transaction", "end-transaction"]);
/** Retourne l'identifiant de commande (historique ou v0.7.76) pour un nom en minuscules, ou undefined. */
export function resolveScriptCommand(name: string): ScriptCommandId | undefined {
  if (Object.hasOwn(SCRIPT_COMMAND_ALIASES, name)) return SCRIPT_COMMAND_ALIASES[name];
  if (resolveMessageType(name)) return "message"; // message.info, message.confirmer, message.modal …
  return EXTRA_COMMAND_INDEX.get(name)?.id;
}

const EVENT_ALIASES: Record<string, ScriptEventName> = {
  click: "click", clic: "click", change: "change", changement: "change", submit: "submit", soumettre: "submit",
  load: "load", chargement: "load", focus: "focus", blur: "blur",
  // v0.7.245 : fermeture d'une interface (équivalent de Workbook_BeforeClose / UserForm_QueryClose). Variable $modefermeture : 0 = fermée par l'utilisateur, 1 = fermée par le code.
  close: "close", fermeture: "close",
};
const TIMER_RE = /^(?:toutes\s+les|chaque|every)\s+(\d+(?:[.,]\d+)?)\s*(ms|millisecondes?|s|secondes?|seconds?)\s*:?$/iu;
const AUDIO_ACTIONS: Record<string, string> = {
  jouer: "play", play: "play", lecture: "play", lire: "play",
  pause: "pause", basculer: "toggle", toggle: "toggle",
  arreter: "stop", "arrêter": "stop", stop: "stop",
  volume: "volume", position: "seek", seek: "seek",
  avancer: "forward", forward: "forward", reculer: "back", back: "back", rewind: "back",
  source: "source", boucle: "loop", loop: "loop",
};
const KEY_HEADER_RE = /^(?:on|when|quand|lorsque)\s+(?:touche|key)\s+(.+?)\s*:?$/iu;
const KEY_UP_HEADER_RE = /^(?:on|when|quand|lorsque)\s+(?:touche-relachee|touche-relâchée|touche-relache|key-up|keyup|key-release)\s+(.+?)\s*:?$/iu;
const HEADER_RE = /^(?:on|when|quand|lorsque)\s+([\p{L}]+)\s*:?$/iu;
/** « fonction total prix quantite » (ou « fonction total avec prix quantite ») : nom puis paramètres, sans parenthèses ni accolades. */
const FUNCTION_RE = /^(?:fonction|function|fn)\s+([\p{L}_][\p{L}\p{N}_-]*)((?:\s+\$?[\p{L}_][\p{L}\p{N}_]*)*)\s*:?$/iu;
const MAX_FUNCTION_PARAMS = 8;
const IDENT = "[\\p{L}_][\\p{L}\\p{N}_]*";
const MODIFIERS = "(?:(?:prive|privé|private|protege|protégé|protected|public|statique|static|abstraite|abstract)\\s+)*";
const IDENT_LIST = `${IDENT}(?:\\s*,\\s*${IDENT})*`;
const CLASS_RE = new RegExp(`^(?:(abstraite|abstract)\\s+)?(?:classe|class)\\s+(?:(abstraite|abstract)\\s+(?=${IDENT}))?(${IDENT})(?:\\s+(?:herite|hérite|etend|étend|extends|inherits)\\s+(${IDENT}))?(?:\\s+(?:implemente|implémente|implements)\\s+(${IDENT_LIST}))?\\s*:?$`, "iu");
const INTERFACE_RE = new RegExp(`^(?:interface|interfaz|kiolesura)\\s+(${IDENT})(?:\\s+(?:herite|hérite|etend|étend|extends)\\s+(${IDENT_LIST}))?\\s*:?$`, "iu");
const PROPERTY_RE = new RegExp(`^(${MODIFIERS})(?:propriete|propriété|property)\\s+(${IDENT})((?:\\s+(?:lire|read|ecrire|écrire|write))*)\\s*:?$`, "iu");
/** Accesseurs d'une propriété : « lire » (« read ») et « ecrire valeur » (« write valeur »). */
const ACCESSOR_RE = new RegExp(`^(lire|read|ecrire|écrire|write)(?:\\s+\\$?(${IDENT}))?\\s*:?$`, "iu");
/** Méthodes natives de tout objet : « $o.est Classe » (« instanceof ») et « $o.nomclasse » (« classname »). */
const BUILTIN_METHODS = new Set(["est", "instanceof", "nomclasse", "classname"]);
const FIELD_RE = new RegExp(`^(${MODIFIERS})(?:champ|field|attribut|attribute)\\s+(${IDENT})(?:\\s+(.*))?$`, "iu");
const METHOD_RE = new RegExp(`^(${MODIFIERS})(?:methode|méthode|method)\\s+(${IDENT})((?:\\s+\\$?${IDENT})*)\\s*:?$`, "iu");
const CTOR_RE = new RegExp(`^(?:constructeur|constructor)((?:\\s+\\$?${IDENT})*)\\s*:?$`, "iu");
/** « $objet.methode », « Classe.methode », « parent.methode » : appel de méthode. */
const METHOD_REF = new RegExp(`^(\\$?${IDENT})\\.(${IDENT})$`, "u");
const OBJ_PREFIX = "obj:";
/** Profondeur maximale d'appels imbriqués (récursion comprise) et nombre maximal d'appels par exécution d'événement. */
const MAX_CALL_DEPTH = 100;
const MAX_CALLS = 20000;
const CALL_WORDS = new Set(["appeler", "call"]);
/** Noms de fonctions du script en cours d'analyse (analyse synchrone : sûr sans passer par chaque fonction d'aide). */
let parsingFunctionNames: Set<string> = new Set();
/** Vrai si le nom désigne une fonction déclarée dans le script en cours d'analyse. */
function isDeclaredFunction(name: string): boolean { return parsingFunctionNames.has(name); }

const KEY_ALIASES: Record<string, string> = {
  espace: " ", space: " ", spacebar: " ", barre: " ", "barre-espace": " ", "barre-d'espace": " ", "barre_espace": " ",
  haut: "arrowup", up: "arrowup", "flèche-haut": "arrowup", "fleche-haut": "arrowup",
  bas: "arrowdown", down: "arrowdown", "flèche-bas": "arrowdown", "fleche-bas": "arrowdown",
  gauche: "arrowleft", left: "arrowleft", "flèche-gauche": "arrowleft", "fleche-gauche": "arrowleft",
  droite: "arrowright", right: "arrowright", "flèche-droite": "arrowright", "fleche-droite": "arrowright",
  entree: "enter", "entrée": "enter", retour: "enter", echap: "escape", "échap": "escape", esc: "escape",
  tabulation: "tab", suppr: "delete", "retour-arriere": "backspace", "retour-arrière": "backspace",
};
/** Normalise un nom de touche (« espace », « Space », « ArrowUp », « a »…) en une clé comparable à KeyboardEvent.key. */
export function normalizeScriptKey(name: string): string {
  if (name === " ") return " ";
  const k = name.trim().toLocaleLowerCase();
  return KEY_ALIASES[k] ?? k;
}

/** Découpe une ligne en mots ; les guillemets " ou ' regroupent un texte (échappement avec \). */
export function componentScriptTokens(line: string): string[] {
  return tokenizeLine(line).map((t) => t.text);
}
function tokenizeLine(line: string): { text: string; quoted: boolean }[] {
  const out: { text: string; quoted: boolean }[] = [];
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '"' || ch === "'" || ch === "“" || ch === "«") {
      const close = ch === "“" ? "”" : ch === "«" ? "»" : ch;
      let text = ""; i++;
      while (i < line.length && line[i] !== close) {
        if (line[i] === "\\" && i + 1 < line.length) {
          const escaped = line[i + 1];
          text += escaped === "n" ? "\n" : escaped === "r" ? "\r" : escaped === "t" ? "\t" : escaped;
          i += 2;
        } else text += line[i++];
      }
      i++; // guillemet fermant (ou fin de ligne)
      out.push({ text, quoted: true });
    } else {
      let text = "";
      while (i < line.length && !/\s/.test(line[i])) text += line[i++];
      out.push({ text, quoted: false });
    }
  }
  return out;
}

type Tok = { text: string; quoted: boolean };

/** Valide une ligne déjà découpée (commande intégrée uniquement) et en fait une instruction ; null + diagnostic sinon. */
function buildStatement(tokens: Tok[], line: number, diagnostics: ScriptDiagnostic[]): ScriptStatement | undefined {
  const commandName = tokens[0].text.replace(/:$/, "").toLocaleLowerCase();
  const command = resolveScriptCommand(commandName);
  if (!command) {
    diagnostics.push({ line, message: looksLikeTypedMessage(commandName) ? `Type de message inconnu « ${tokens[0].text} » (message.${MESSAGE_TYPE_LIST.replaceAll(", ", ", message.")}).` : `Commande inconnue « ${tokens[0].text} »` });
    return undefined;
  }
  const rest = tokens.slice(1);
  const variant = resolveMessageType(commandName);
  if (variant) {
    try {
      const spec = parseMessageArgs(variant, rest.map((t) => t.text), rest.map((t) => t.quoted));
      for (const branch of [spec.yes, spec.no]) {
        const nested = branch?.name.toLocaleLowerCase() ?? "";
        const id = resolveScriptCommand(nested);
        if (branch && ((!id && !findLibraryCommand(nested) && !isDeclaredFunction(nested)) || (id && CONTROL_COMMANDS.has(id)))) throw new MessageSyntaxError(`Commande inconnue ou interdite après alors / sinon : « ${branch.name} ».`);
      }
    } catch (error) { diagnostics.push({ line, message: error instanceof MessageSyntaxError ? error.message : String(error) }); return undefined; }
  }
  if (command === "if" || command === "unless") {
    const thenAt = rest.findIndex((t) => !t.quoted && /^(alors|then)$/i.test(t.text));
    const nestedId = thenAt >= 0 ? resolveScriptCommand((rest[thenAt + 1]?.text || "").toLocaleLowerCase()) : undefined;
    if (thenAt !== 3 || (!nestedId && !findLibraryCommand((rest[thenAt + 1]?.text || "").toLocaleLowerCase()) && !isDeclaredFunction((rest[thenAt + 1]?.text || "").toLocaleLowerCase())) || (nestedId && CONTROL_COMMANDS.has(nestedId))) { diagnostics.push({ line, message: command === "if" ? 'Syntaxe : si "Cible" >= 100 alors commande …' : 'Syntaxe : sauf-si "Cible" >= 100 alors commande …' }); return undefined; }
    if (!COMPARATORS.includes(rest[1].text)) { diagnostics.push({ line, message: `Comparateur inconnu « ${rest[1].text} » (= != < <= > >=)` }); return undefined; }
  }
  if (command === "cards") {
    const header = parseCardsHeader(rest.map((t) => t.text), rest.map((t) => t.quoted));
    if (typeof header === "string") { diagnostics.push({ line, message: header }); return undefined; }
  }
  if (command === "repeat") {
    const at = rest[1] && !rest[1].quoted && /^(fois|times|x)$/i.test(rest[1].text) ? 2 : 1;
    const nestedId = resolveScriptCommand((rest[at]?.text || "").toLocaleLowerCase());
    if (!rest.length || (!nestedId && !findLibraryCommand((rest[at]?.text || "").toLocaleLowerCase()) && !isDeclaredFunction((rest[at]?.text || "").toLocaleLowerCase())) || (nestedId && CONTROL_COMMANDS.has(nestedId))) { diagnostics.push({ line, message: "Syntaxe : repeter 3 [fois] commande …" }); return undefined; }
  }
  return { line, command, args: rest.map((t) => t.text), quoted: rest.map((t) => t.quoted), ...(variant ? { variant } : {}) };
}

/** Développe une commande de bibliothèque (macro) en instructions intégrées ; les arguments %1…%9 et %* sont substitués. */
function expandLibraryCommand(entry: RegisteredCommand, callName: string, args: Tok[], line: number, diagnostics: ScriptDiagnostic[]): ScriptStatement[] {
  const { command } = entry;
  if (args.length < command.minArgs || (command.maxArgs !== undefined && args.length > command.maxArgs)) {
    diagnostics.push({ line, message: `Syntaxe : ${command.usage}` });
    return [];
  }
  const out: ScriptStatement[] = [];
  for (const bodyLine of command.body) {
    const text = bodyLine.trim();
    if (!text || text.startsWith("#") || text.startsWith("//")) continue;
    const tokens: Tok[] = [];
    for (const token of tokenizeLine(text)) {
      if (!token.quoted && token.text === "%*") { tokens.push(...args); continue; }
      if (!token.quoted && /^%\d$/.test(token.text)) { const a = args[Number(token.text[1]) - 1]; if (a) tokens.push(a); else tokens.push({ text: "", quoted: true }); continue; }
      tokens.push({ text: token.text.replace(/%(\d)/g, (_, n) => args[Number(n) - 1]?.text ?? ""), quoted: token.quoted });
    }
    const statement = buildStatement(tokens, line, diagnostics);
    if (!statement) { diagnostics[diagnostics.length - 1] && (diagnostics[diagnostics.length - 1].message = `${callName} (${entry.library.id}) : ${diagnostics[diagnostics.length - 1].message}`); return []; }
    out.push(statement);
  }
  return out;
}

export interface ParseOptions {
  /** « interface » : code de l'interface (variables globales, fonctions partagées, « quand chargement »). */
  scope?: "interface";
  /** Code de l'interface active : ses fonctions sont utilisables dans ce script. */
  interfaceSource?: string;
}
const VARIABLE_NAME = /^\$[\p{L}_][\p{L}\p{N}_]*$/u;
/** Variable ou champ d'objet : $x, $objet.champ, $Classe.statique. */
const VARIABLE_REF = /^\$[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)*$/u;

/** « $total = 0 », « $x = $y », « $x = total 12 3 » : affectation sans commande, équivalente à set (et appel de fonction). */
function assignmentStatements(tokens: ReturnType<typeof tokenizeLine>, line: number, names: Set<string>, isMethodRef: (text: string) => boolean = () => false): ScriptStatement[] {
  const target = tokens[0]; const rest = tokens.slice(2);
  const callAt = !rest[0].quoted && CALL_WORDS.has(rest[0].text.toLocaleLowerCase()) && rest[1] ? 1 : 0;
  const fn = rest[callAt];
  if (fn && !fn.quoted && (names.has(fn.text.toLocaleLowerCase()) || isMethodRef(fn.text))) {
    const ref = names.has(fn.text.toLocaleLowerCase()) ? fn.text.toLocaleLowerCase() : fn.text;
    const args = rest.slice(callAt + 1);
    return [
      { line, command: "set", args: ["$resultat", ""], quoted: [false, true] },
      { line, command: "call", args: [ref, ...args.map((t) => t.text)], quoted: [true, ...args.map((t) => t.quoted)] },
      { line, command: "set", args: [target.text, "{$resultat}"], quoted: [target.quoted, true] },
    ];
  }
  const value = rest.map((t) => (!t.quoted && VARIABLE_REF.test(t.text) ? `{${t.text}}` : t.text)).join(" ");
  return [{ line, command: "set", args: [target.text, value], quoted: [target.quoted, true] }];
}

export function parseComponentScript(source: string, options: ParseOptions = {}): ParsedScript {
  if (programming() === "python") {
    const py = pythonToScript(source);
    const parsed = parseBerkiosScript(py.source, { ...options, interfaceSource: undefined });
    return py.errors.length ? { ...parsed, diagnostics: py.errors } : parsed;
  }
  const parsed = parseBerkiosScript(source, options);
  if (programming() === "berkios") {
    const line = source.split("\n").findIndex((l) => /^\s*(python\s*:?\s*$|import\s|from\s+\S+\s+import\s|def\s)/.test(l));
    const used = [...Object.values(parsed.handlers), ...Object.values(parsed.keys)].flat().find((s) => s?.command === "python");
    if (line >= 0 || used) return { ...parsed, diagnostics: [{ line: line >= 0 ? line + 1 : used!.line, message: "Projet BERKIOS uniquement : le code Python n'est pas autorisé (Projet → Langage de programmation)." }, ...parsed.diagnostics] };
  }
  return parsed;
}

function parseBerkiosScript(source: string, options: ParseOptions = {}): ParsedScript {
  const interfaceScope = options.scope === "interface";
  const handlers: ParsedScript["handlers"] = {};
  const keys: ParsedScript["keys"] = {};
  const keysUp: ParsedScript["keysUp"] = {};
  let currentKey: string | null = null;
  let currentKeyUp: string | null = null;
  const timers: ScriptTimer[] = [];
  const diagnostics: ScriptDiagnostic[] = [];
  const functions: ScriptFunctionTable = { byName: new Map(), depth: 0 };
  let current: ScriptEventName = interfaceScope ? "load" : "click";
  let currentTimer: ScriptTimer | null = null;
  let currentFunction: ScriptFunction | null = null;
  let currentClass: ScriptClass | null = null;
  let currentProperty: ScriptProperty | null = null;
  let propertyIndent = 0; let accessorIndent: number | null = null;
  const indentOf = (text: string) => text.match(/^[ \t]*/)![0].replace(/\t/g, "  ").length;
  /** Blocs ouverts (« cartes … ») : leur corps est formé des lignes suivantes, plus indentées que l'en-tête. */
  const blocks: { statement: ScriptStatement; indent: number }[] = [];
  const blockHeaders: ScriptStatement[] = [];
  // « transaction … fin-transaction » : bloc délimité par un marqueur de fin ; il ne s'imbrique pas et reste dans un même événement / fonction.
  let txOpen: { statement: ScriptStatement; home: ScriptStatement[] } | undefined;
  const homeOf = (): ScriptStatement[] => {
    const open = blocks[blocks.length - 1];
    if (open) return open.statement.body!;
    if (currentFunction) return currentFunction.statements;
    if (currentTimer) return currentTimer.statements;
    if (currentKeyUp !== null) return keysUp[currentKeyUp];
    if (currentKey !== null) return keys[currentKey];
    return (handlers[current] ||= []);
  };
  /** Range une instruction dans son conteneur (corps de carte, transaction, fonction, minuterie, touche ou événement). */
  const place = (statement: ScriptStatement): void => {
    const home = homeOf();
    if (txOpen && txOpen.home !== home) {
      diagnostics.push({ line: txOpen.statement.line, message: "« transaction » n'est pas fermée par « fin-transaction » dans le même bloc (événement, fonction, minuterie…)." });
      txOpen = undefined;
    }
    if (statement.command === "end-transaction") {
      if (!txOpen) diagnostics.push({ line: statement.line, message: "« fin-transaction » sans « transaction » ouverte." });
      else txOpen = undefined;
      return;
    }
    if (statement.command === "transaction") {
      if (txOpen) { diagnostics.push({ line: statement.line, message: "Une « transaction » ne peut pas en contenir une autre." }); return; }
      if (blocks.length) { diagnostics.push({ line: statement.line, message: "« transaction » ne se place pas dans une boucle « cartes »." }); return; }
      statement.body = [];
      home.push(statement);
      txOpen = { statement, home };
      return;
    }
    if (txOpen) {
      if (statement.command === "cards") { diagnostics.push({ line: statement.line, message: "Une boucle « cartes » ne se place pas dans une « transaction »." }); return; }
      txOpen.statement.body!.push(statement);
      return;
    }
    home.push(statement);
  };
  const classes = new Map<string, ScriptClass>();
  const methodNames = new Set<string>(["constructeur", "constructor"]);
  functions.classes = classes; functions.methodNames = methodNames;
  const lines = source.split(/\r?\n/);

  // Fonctions de l'interface : héritées (utilisables, redéfinissables) par le code des composants.
  const own = new Set<string>();
  let inherited: ScriptFunctionTable | undefined;
  if (!interfaceScope && options.interfaceSource?.trim()) {
    const iface = parseComponentScript(options.interfaceSource, { scope: "interface" });
    if (iface.diagnostics.length) diagnostics.push({ line: 1, message: `Code de l'interface, ligne ${iface.diagnostics[0].line} : ${iface.diagnostics[0].message}` });
    else inherited = iface.functions;
  }
  inherited?.classes?.forEach((cls, key) => classes.set(key, cls));
  inherited?.methodNames?.forEach((m) => methodNames.add(m));

  // Première passe : les fonctions peuvent être appelées avant d'être déclarées.
  const names = new Set<string>();
  inherited?.byName.forEach((fn, key) => { functions.byName.set(key, fn); names.add(key); });
  for (const line of lines) { const t = line.trim(); const m = FUNCTION_RE.exec(t); if (m) names.add(m[1].toLocaleLowerCase()); const mm = METHOD_RE.exec(t); if (mm) methodNames.add(mm[2].toLocaleLowerCase()); if (CLASS_RE.test(t) || INTERFACE_RE.test(t)) BUILTIN_METHODS.forEach((b) => methodNames.add(b)); }
  const isMethodRef = (text: string) => { const m = METHOD_REF.exec(text); return Boolean(m && methodNames.has(m[2].toLocaleLowerCase())); };
  parsingFunctionNames = names;
  const inlineContext = {
    isBerkiosWord: (word: string) => Boolean(resolveScriptCommand(word)) || Boolean(findLibraryCommand(word)) || names.has(word),
    pythonNames: new Set<string>(),
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith("#") || raw.startsWith("//")) continue;
    const lineIndent = indentOf(lines[i]);
    while (blocks.length && lineIndent <= blocks[blocks.length - 1].indent) blocks.pop();
    const classHeader = isPythonClass(lines, i) ? null : CLASS_RE.exec(raw);
    const interfaceHeader = classHeader ? null : INTERFACE_RE.exec(raw);
    if (classHeader || interfaceHeader) {
      currentTimer = null; currentKey = null; currentKeyUp = null; currentFunction = null; currentProperty = null;
      const isInterface = Boolean(interfaceHeader);
      const cname = isInterface ? interfaceHeader![1] : classHeader![3]; const ckey = cname.toLocaleLowerCase();
      if (classes.has(ckey) && !inherited?.classes?.has(ckey)) { diagnostics.push({ line: i + 1, message: `${isInterface ? "L'interface" : "La classe"} « ${cname} » est déclarée deux fois (une classe et une interface ne peuvent pas porter le même nom).` }); currentClass = null; continue; }
      const listed = (isInterface ? interfaceHeader![2] : classHeader![5]) ?? "";
      currentClass = { name: cname, line: i + 1, parent: isInterface ? null : classHeader![4] ?? null, abstract: isInterface || Boolean(classHeader![1] || classHeader![2]), fields: [], interfaces: listed.split(",").map((x) => x.trim()).filter(Boolean), isInterface, properties: [] };
      classes.set(ckey, currentClass);
      continue;
    }
    // Bloc Python natif au sein du code BERKIOS : son corps est conservé tel quel
    // (après dé-indent) et n'est pas interprété comme des commandes BERKIOS.
    if (/^python\s*:?$/i.test(raw)) {
      const bodyLines: string[] = [];
      let j = i + 1;
      let minIndent = Number.POSITIVE_INFINITY;
      for (; j < lines.length; j++) {
        const candidate = lines[j];
        if (!candidate.trim()) { bodyLines.push(""); continue; }
        const candidateIndent = indentOf(candidate);
        if (candidateIndent <= lineIndent) break;
        minIndent = Math.min(minIndent, candidateIndent);
        bodyLines.push(candidate);
      }
      while (bodyLines.length && bodyLines[bodyLines.length - 1] === "") bodyLines.pop();
      if (!bodyLines.some((line) => line.trim())) diagnostics.push({ line: i + 1, message: "Le bloc Python est vide : ajoutez du code Python en retrait sous « python : »." });
      else {
        const code = bodyLines.map((line) => line.trim() ? line.slice(Math.min(minIndent, line.length)) : "").join("\n");
        const statement: ScriptStatement = { line: i + 1, command: "python", args: [code], quoted: [true] };
        place(statement);
      }
      i = j - 1;
      continue;
    }
    if (currentClass && !FUNCTION_RE.test(raw) && !TIMER_RE.test(raw) && !KEY_UP_HEADER_RE.test(raw) && !KEY_HEADER_RE.test(raw) && !HEADER_RE.test(raw)) {
      const accessor: RegExpExecArray | null = currentProperty ? ACCESSOR_RE.exec(raw) : null;
      if (accessor && currentProperty && indentOf(lines[i]) > propertyIndent && (accessorIndent === null || indentOf(lines[i]) === accessorIndent)) {
        const isGet = /^(lire|read)$/i.test(accessor[1]);
        const slot = isGet ? "getter" : "setter";
        accessorIndent = indentOf(lines[i]);
        currentTimer = null; currentKey = null; currentKeyUp = null; currentFunction = null;
        if (isGet && accessor[2]) { diagnostics.push({ line: i + 1, message: "« lire » n'a pas de paramètre (écrivez « lire » seul)." }); continue; }
        if (currentProperty[slot]) { diagnostics.push({ line: i + 1, message: `La propriété « ${currentProperty.name} » a déjà un accesseur « ${isGet ? "lire" : "ecrire"} ».` }); continue; }
        const given = isGet ? [] : [`$${accessor[2] ?? "valeur"}`];
        const params = currentProperty.static ? given : ["$self", ...given];
        const key = `${currentClass.name}.${isGet ? "get" : "set"}:${currentProperty.name}`.toLocaleLowerCase();
        currentFunction = { name: key, line: i + 1, params, locals: [...params], statements: [], owner: currentClass.name, method: `${isGet ? "get" : "set"}:${currentProperty.name}`.toLocaleLowerCase(), kind: currentProperty.static ? "static" : "method", visibility: "public", abstract: false };
        own.add(key); functions.byName.set(key, currentFunction); currentProperty[slot] = key;
        continue;
      }
      const property: RegExpExecArray | null = accessor ? null : PROPERTY_RE.exec(raw);
      if (property) {
        const pmods: string[] = property[1].toLocaleLowerCase().split(/\s+/).filter(Boolean);
        const phas = (...words: string[]): boolean => pmods.some((m: string) => words.includes(m));
        const pname: string = property[2];
        currentTimer = null; currentKey = null; currentKeyUp = null; currentFunction = null; currentProperty = null;
        const contractWords: string[] = property[3].toLocaleLowerCase().split(/\s+/).filter(Boolean);
        if (phas("abstraite", "abstract")) { diagnostics.push({ line: i + 1, message: "Une propriété ne peut pas être abstraite (déclarez-la dans une interface : « propriete nom »)." }); continue; }
        if (currentClass.isInterface) {
          if (pmods.length) { diagnostics.push({ line: i + 1, message: "Dans une interface, écrivez « propriete nom [lire] [ecrire] » sans modificateur." }); continue; }
          if (currentClass.properties.some((x) => x.name.toLocaleLowerCase() === pname.toLocaleLowerCase())) { diagnostics.push({ line: i + 1, message: `La propriété « ${pname} » est déclarée deux fois dans l'interface « ${currentClass.name} ».` }); continue; }
          const wantsRead = contractWords.length === 0 || contractWords.some((w) => w === "lire" || w === "read");
          const wantsWrite = contractWords.some((w) => w === "ecrire" || w === "écrire" || w === "write");
          currentClass.properties.push({ name: pname, line: i + 1, visibility: "public", getter: null, setter: null, owner: currentClass.name, static: false, contract: { read: wantsRead, write: wantsWrite } });
          continue;
        }
        if (contractWords.length) { diagnostics.push({ line: i + 1, message: "« lire » / « ecrire » à la suite du nom ne servent que dans une interface ; dans une classe, écrivez-les en retrait sous « propriete »." }); continue; }
        const lower = pname.toLocaleLowerCase();
        if (currentClass.fields.some((f) => f.name.toLocaleLowerCase() === lower) || currentClass.properties.some((x) => x.name.toLocaleLowerCase() === lower)) { diagnostics.push({ line: i + 1, message: `« ${pname} » est déjà déclaré dans la classe « ${currentClass.name} ».` }); continue; }
        currentProperty = { name: pname, line: i + 1, visibility: phas("prive", "privé", "private") ? "private" : phas("protege", "protégé", "protected") ? "protected" : "public", getter: null, setter: null, owner: currentClass.name, static: phas("statique", "static") };
        currentClass.properties.push(currentProperty);
        propertyIndent = indentOf(lines[i]); accessorIndent = null;
        continue;
      }
      const field = FIELD_RE.exec(raw);
      const method = field ? null : METHOD_RE.exec(raw);
      const ctor = field || method ? null : CTOR_RE.exec(raw);
      if (field || method || ctor) {
        const mods = (field?.[1] ?? method?.[1] ?? "").toLocaleLowerCase().split(/\s+/).filter(Boolean);
        const has = (...words: string[]) => mods.some((m) => words.includes(m));
        const visibility: "public" | "private" | "protected" = has("prive", "privé", "private") ? "private" : has("protege", "protégé", "protected") ? "protected" : "public";
        currentProperty = null;
        if (field) {
          currentFunction = null;
          const fname = field[2];
          if (currentClass.isInterface) { diagnostics.push({ line: i + 1, message: "Une interface ne déclare que des signatures « methode nom paramètres » (pas de champ)." }); continue; }
          if (currentClass.properties.some((x) => x.name.toLocaleLowerCase() === fname.toLocaleLowerCase())) { diagnostics.push({ line: i + 1, message: `« ${fname} » est déjà une propriété de la classe « ${currentClass.name} ».` }); continue; }
          if (has("abstraite", "abstract")) { diagnostics.push({ line: i + 1, message: "Seule une méthode peut être abstraite." }); continue; }
          if (currentClass.fields.some((f) => f.name.toLocaleLowerCase() === fname.toLocaleLowerCase())) { diagnostics.push({ line: i + 1, message: `Le champ « ${fname} » est déclaré deux fois dans la classe « ${currentClass.name} ».` }); continue; }
          const valueTokens = tokenizeLine(field[3] ?? "");
          const quoted = valueTokens.length !== 1 || valueTokens[0].quoted;
          currentClass.fields.push({ name: fname, line: i + 1, value: valueTokens.length === 1 ? valueTokens[0].text : valueTokens.map((t) => t.text).join(" "), quoted, visibility, static: has("statique", "static"), owner: currentClass.name });
          continue;
        }
        const isCtor = Boolean(ctor);
        const mname = isCtor ? "constructeur" : method![2];
        const words = (isCtor ? ctor![1] : method![3]).trim().split(/\s+/).filter(Boolean);
        const declared = words.map((w) => (w.startsWith("$") ? w : `$${w}`));
        const isStatic = has("statique", "static");
        const isAbstract = has("abstraite", "abstract") || currentClass.isInterface;
        if (currentClass.isInterface && (isCtor || isStatic || visibility !== "public")) { diagnostics.push({ line: i + 1, message: "Une interface ne contient que des méthodes d'instance publiques (ni constructeur, ni statique, ni privé)." }); continue; }
        const key = `${currentClass.name}.${mname}`.toLocaleLowerCase();
        currentTimer = null; currentKey = null; currentKeyUp = null; currentFunction = null;
        if (isCtor && (isStatic || isAbstract)) { diagnostics.push({ line: i + 1, message: "Un constructeur ne peut être ni statique ni abstrait." }); continue; }
        if (isStatic && isAbstract) { diagnostics.push({ line: i + 1, message: "Une méthode ne peut pas être à la fois statique et abstraite." }); continue; }
        if (isAbstract && !currentClass.abstract) { diagnostics.push({ line: i + 1, message: `La méthode abstraite « ${mname} » exige une classe abstraite (« abstraite classe ${currentClass.name} »).` }); continue; }
        if (own.has(key)) { diagnostics.push({ line: i + 1, message: `La méthode « ${mname} » est déclarée deux fois dans la classe « ${currentClass.name} ».` }); continue; }
        if (currentClass.fields.some((f) => f.name.toLocaleLowerCase() === mname.toLocaleLowerCase())) { diagnostics.push({ line: i + 1, message: `« ${mname} » est déjà un champ de la classe « ${currentClass.name} ».` }); continue; }
        const params = isStatic ? declared : ["$self", ...declared];
        if (declared.length > MAX_FUNCTION_PARAMS) { diagnostics.push({ line: i + 1, message: `Une méthode accepte ${MAX_FUNCTION_PARAMS} paramètres au maximum.` }); continue; }
        if (new Set(params).size !== params.length) { diagnostics.push({ line: i + 1, message: "Deux paramètres portent le même nom (« self » est réservé)." }); continue; }
        currentFunction = { name: key, line: i + 1, params, locals: [...params], statements: [], owner: currentClass.name, method: mname.toLocaleLowerCase(), kind: isCtor ? "constructor" : isStatic ? "static" : "method", visibility, abstract: isAbstract };
        own.add(key); functions.byName.set(key, currentFunction);
        continue;
      }
      if (!currentFunction) { diagnostics.push({ line: i + 1, message: `Dans la classe « ${currentClass.name} », déclarez « champ nom [valeur] », « methode nom paramètres » ou « constructeur paramètres ».` }); continue; }
    }
    const fnHeader = FUNCTION_RE.exec(raw);
    if (fnHeader) {
      currentClass = null;
      const name = fnHeader[1].toLocaleLowerCase();
      const words = fnHeader[2].trim().split(/\s+/).filter(Boolean);
      if (words.length && /^(avec|with)$/i.test(words[0])) words.shift();
      const params = words.map((w) => (w.startsWith("$") ? w : `$${w}`));
      currentTimer = null; currentKey = null; currentKeyUp = null; currentFunction = null;
      if (resolveScriptCommand(name) || findLibraryCommand(name)) { diagnostics.push({ line: i + 1, message: `« ${fnHeader[1]} » est déjà le nom d'une commande : choisissez un autre nom de fonction.` }); continue; }
      if (own.has(name)) { diagnostics.push({ line: i + 1, message: `La fonction « ${fnHeader[1]} » est déclarée deux fois.` }); continue; }
      if (params.length > MAX_FUNCTION_PARAMS) { diagnostics.push({ line: i + 1, message: `Une fonction accepte ${MAX_FUNCTION_PARAMS} paramètres au maximum.` }); continue; }
      if (new Set(params).size !== params.length) { diagnostics.push({ line: i + 1, message: "Deux paramètres portent le même nom." }); continue; }
      currentFunction = { name, line: i + 1, params, locals: [...params], statements: [] };
      own.add(name); functions.byName.set(name, currentFunction);
      continue;
    }
    const timer = TIMER_RE.exec(raw);
    if (timer) {
      const value = Number(timer[1].replace(",", "."));
      const ms = /^m/i.test(timer[2]) ? value : value * 1000;
      if (!(ms >= 20 && ms <= 3600000)) { diagnostics.push({ line: i + 1, message: "La période doit être comprise entre 20 ms et 1 heure." }); continue; }
      if (interfaceScope) { diagnostics.push({ line: i + 1, message: "Le code de l'interface accepte les variables, les fonctions et « quand chargement » (pas de minuterie)." }); continue; }
      currentTimer = { ms: Math.round(ms), statements: [] }; currentKey = null; currentKeyUp = null; currentFunction = null; currentClass = null; timers.push(currentTimer); continue;
    }
    const keyUpHeader = KEY_UP_HEADER_RE.exec(raw);
    if (keyUpHeader) {
      const name = tokenizeLine(keyUpHeader[1])[0]?.text ?? "";
      if (!name) { diagnostics.push({ line: i + 1, message: "Précisez une touche : quand touche-relachee bas" }); continue; }
      currentKeyUp = normalizeScriptKey(name); currentTimer = null; currentKey = null; currentFunction = null; currentClass = null; keysUp[currentKeyUp] ||= []; continue;
    }
    const keyHeader = KEY_HEADER_RE.exec(raw);
    if (keyHeader) {
      const name = tokenizeLine(keyHeader[1])[0]?.text ?? "";
      if (interfaceScope) { diagnostics.push({ line: i + 1, message: "Le code de l'interface accepte les variables, les fonctions et « quand chargement » (pas de touche)." }); continue; }
      if (!name) { diagnostics.push({ line: i + 1, message: "Précisez une touche : quand touche espace" }); continue; }
      currentKey = normalizeScriptKey(name); currentKeyUp = null; currentTimer = null; currentFunction = null; currentClass = null; keys[currentKey] ||= []; continue;
    }
    const header = HEADER_RE.exec(raw);
    if (header) {
      const ev = EVENT_ALIASES[header[1].toLowerCase()];
      if (!ev) { diagnostics.push({ line: i + 1, message: `Événement inconnu « ${header[1]} »` }); continue; }
      if (interfaceScope && ev !== "load" && ev !== "close") { diagnostics.push({ line: i + 1, message: "Le code de l'interface accepte seulement « quand chargement » et « quand fermeture » ; les clics se programment dans les composants." }); continue; }
      current = ev; currentTimer = null; currentKey = null; currentKeyUp = null; currentFunction = null; currentClass = null; continue;
    }
    // Python « nu » : écrit directement parmi les commandes BERKIOS, sans « python: ». Voir python-inline.ts.
    if (!currentClass) {
      const inline = collectInlinePython(lines, i, inlineContext);
      if (inline) {
        const statement: ScriptStatement = { line: i + 1, command: "python", args: [inline.code, "inline"], quoted: [true, true] };
        place(statement);
        i = inline.endIndex - 1;
        continue;
      }
    }
    const tokens = tokenizeLine(normalizeMessageParentheses(raw));
    const name = tokens[0].text.replace(/:$/, "").toLocaleLowerCase();
    const isCommand = Boolean(resolveScriptCommand(name));
    const lib = isCommand ? undefined : findLibraryCommand(name);
    let built: (ScriptStatement | undefined)[];
    if (!isCommand && !lib && tokens.length >= 3 && !tokens[1].quoted && tokens[1].text === "=") {
      built = assignmentStatements(tokens, i + 1, names, isMethodRef);
    } else if (!isCommand && !lib && !tokens[0].quoted && isMethodRef(tokens[0].text)) {
      // « $compte.deposer 50 », « Compte.creer 3 », « parent.deposer 5 » : appel de méthode.
      built = [{ line: i + 1, command: "call", args: [tokens[0].text, ...tokens.slice(1).map((t) => t.text)], quoted: [true, ...tokens.slice(1).map((t) => t.quoted)] }];
    } else if (!isCommand && !lib && names.has(name)) {
      // Appel direct par le nom : « total 12 3 » équivaut à « appeler total 12 3 ».
      built = [{ line: i + 1, command: "call", args: [name, ...tokens.slice(1).map((t) => t.text)], quoted: [true, ...tokens.slice(1).map((t) => t.quoted)] }];
    } else built = lib ? expandLibraryCommand(lib, name, tokens.slice(1), i + 1, diagnostics) : [buildStatement(tokens, i + 1, diagnostics)];
    for (const statement of built) {
      if (!statement) continue;
      if (statement.command === "local") {
        const variable = statement.args[0] ? (statement.args[0].startsWith("$") ? statement.args[0] : `$${statement.args[0]}`) : "";
        if (!currentFunction) { diagnostics.push({ line: i + 1, message: "« local » se place dans une fonction, sous sa déclaration." }); continue; }
        if (!VARIABLE_NAME.test(variable)) { diagnostics.push({ line: i + 1, message: "Syntaxe : local nom [valeur]" }); continue; }
        statement.args[0] = variable; statement.quoted[0] = false;
        if (!currentFunction.locals.includes(variable)) currentFunction.locals.push(variable);
      }
      const openBlock = blocks[blocks.length - 1];
      if (statement.command === "cards") {
        if (txOpen && txOpen.home === homeOf()) { diagnostics.push({ line: i + 1, message: "Une boucle « cartes » ne se place pas dans une « transaction »." }); continue; }
        if (openBlock) { diagnostics.push({ line: i + 1, message: "Une boucle « cartes » ne peut pas contenir une autre boucle « cartes »." }); continue; }
        statement.body = []; blockHeaders.push(statement);
      }
      place(statement);
      if (statement.command === "cards" && statement.body && !openBlock) blocks.push({ statement, indent: lineIndent });
    }
  }
  if (txOpen) diagnostics.push({ line: txOpen.statement.line, message: "« transaction » n'est jamais fermée : ajoutez « fin-transaction »." });
  for (const header of blockHeaders) if (!header.body!.length) diagnostics.push({ line: header.line, message: "La boucle « cartes » est vide : ajoutez le corps de la carte (panneau, label, bouton…) en retrait sous l'en-tête." });

  // Interfaces : une méthode sans corps est une signature à implémenter ; avec un corps, c'est une méthode par défaut.
  functions.byName.forEach((fn) => { if (fn.owner && classes.get(fn.owner.toLocaleLowerCase())?.isInterface && !inherited?.byName.has(fn.name)) fn.abstract = fn.statements.length === 0; });

  // Classes : parent existant, pas de cycle, champs hérités sans doublon, méthodes abstraites implémentées.
  const chainFrom = (cls: ScriptClass): ScriptClass[] => { const out: ScriptClass[] = []; for (let cur: ScriptClass | undefined = cls; cur && out.length < 50; cur = cur.parent ? classes.get(cur.parent.toLocaleLowerCase()) : undefined) out.unshift(cur); return out; };
  const methodOf = (cls: string, name: string): ScriptFunction | undefined => {
    for (let cur: ScriptClass | undefined = classes.get(cls.toLocaleLowerCase()), guard = 0; cur && guard < 50; cur = cur.parent ? classes.get(cur.parent.toLocaleLowerCase()) : undefined, guard++) {
      const fn = functions.byName.get(`${cur.name}.${name}`.toLocaleLowerCase());
      if (fn) return fn;
    }
    const start = classes.get(cls.toLocaleLowerCase());
    if (start) for (const iname of interfaceClosure(classes, start)) { const fn = functions.byName.get(`${classes.get(iname)?.name ?? iname}.${name}`.toLocaleLowerCase()); if (fn && !fn.abstract) return fn; }
    return undefined;
  };
  classes.forEach((cls) => {
    if (inherited?.classes?.get(cls.name.toLocaleLowerCase()) === cls) return;
    // Interfaces : elles existent, sont bien des interfaces, et ne forment pas de cycle.
    for (const iname of cls.interfaces) {
      const target = classes.get(iname.toLocaleLowerCase());
      if (!target) diagnostics.push({ line: cls.line, message: `${cls.isInterface ? "L'interface" : "La classe"} « ${cls.name} » ${cls.isInterface ? "étend" : "implémente"} « ${iname} », qui n'existe pas.` });
      else if (!target.isInterface) diagnostics.push({ line: cls.line, message: `« ${iname} » est une classe : ${cls.isInterface ? "une interface n'étend que des interfaces" : "après « implemente », indiquez des interfaces (« herite » sert aux classes)"}.` });
    }
    if (cls.isInterface) {
      if (interfaceClosure(classes, cls).has(cls.name.toLocaleLowerCase())) diagnostics.push({ line: cls.line, message: `Cycle d'héritage détecté dans l'interface « ${cls.name} ».` });
      return;
    }
    if (cls.parent) {
      const parent = classes.get(cls.parent.toLocaleLowerCase());
      if (!parent) { diagnostics.push({ line: cls.line, message: `La classe « ${cls.name} » hérite de « ${cls.parent} », qui n'existe pas.` }); return; }
      if (parent.isInterface) { diagnostics.push({ line: cls.line, message: `« ${cls.parent} » est une interface : écrivez « classe ${cls.name} implemente ${cls.parent} ».` }); return; }
      const seen = new Set([cls.name.toLocaleLowerCase()]);
      for (let cur: ScriptClass | undefined = parent; cur; cur = cur.parent ? classes.get(cur.parent.toLocaleLowerCase()) : undefined) {
        if (seen.has(cur.name.toLocaleLowerCase())) { diagnostics.push({ line: cls.line, message: `Cycle d'héritage détecté à la classe « ${cur.name} ».` }); return; }
        seen.add(cur.name.toLocaleLowerCase());
        for (const f of cur.fields) if (cls.fields.some((own) => own.name.toLocaleLowerCase() === f.name.toLocaleLowerCase())) diagnostics.push({ line: cls.fields.find((own) => own.name.toLocaleLowerCase() === f.name.toLocaleLowerCase())!.line, message: `Le champ « ${f.name} » existe déjà dans la classe parente « ${cur.name} ».` });
      }
    }
    if (!cls.abstract) {
      for (let cur: ScriptClass | undefined = cls, guard = 0; cur && guard < 50; cur = cur.parent ? classes.get(cur.parent.toLocaleLowerCase()) : undefined, guard++) {
        for (const fn of functions.byName.values()) {
          if (fn.owner?.toLocaleLowerCase() !== cur.name.toLocaleLowerCase() || !fn.abstract) continue;
          const impl = methodOf(cls.name, fn.method!);
          if (!impl || impl.abstract) diagnostics.push({ line: cls.line, message: `La classe « ${cls.name} » doit implémenter la méthode abstraite « ${fn.method} » de « ${cur.name} ».` });
        }
      }
      for (const iname of interfaceClosure(classes, cls)) {
        const iface = classes.get(iname);
        if (!iface?.isInterface) continue;
        for (const sig of functions.byName.values()) {
          if (sig.owner?.toLocaleLowerCase() !== iname || !sig.method) continue;
          const impl = methodOf(cls.name, sig.method);
          if (sig.abstract && (!impl || impl.abstract || impl.kind === "static")) diagnostics.push({ line: cls.line, message: `La classe « ${cls.name} » doit implémenter la méthode « ${sig.method} » de l'interface « ${iface.name} ».` });
          else if (impl && impl.owner?.toLocaleLowerCase() !== iname && impl.params.length !== sig.params.length) diagnostics.push({ line: impl.line, message: `La méthode « ${sig.method} » de « ${impl.owner} » doit avoir ${sig.params.length - 1} paramètre(s) comme dans l'interface « ${iface.name} » (elle en a ${impl.params.length - 1}).` });
        }
        // Propriétés exigées par l'interface : un champ ou une propriété du même nom, avec les accesseurs demandés.
        for (const want of iface.properties) {
          if (!want.contract) continue;
          const provided = [...chainFrom(cls)].reverse();
          const prop = provided.map((c) => c.properties.find((x) => !x.static && x.name.toLocaleLowerCase() === want.name.toLocaleLowerCase())).find(Boolean);
          const field = provided.map((c) => c.fields.find((x) => !x.static && x.name.toLocaleLowerCase() === want.name.toLocaleLowerCase())).find(Boolean);
          if (!prop && !field) diagnostics.push({ line: cls.line, message: `La classe « ${cls.name} » doit avoir un champ ou une propriété « ${want.name} » (exigé par l'interface « ${iface.name} »).` });
          else if (prop && want.contract.read && !prop.getter) diagnostics.push({ line: prop.line, message: `La propriété « ${want.name} » doit avoir un accesseur « lire » (interface « ${iface.name} »).` });
          else if (prop && want.contract.write && !prop.setter) diagnostics.push({ line: prop.line, message: `La propriété « ${want.name} » doit avoir un accesseur « ecrire » (interface « ${iface.name} »).` });
        }
      }
    }
  });

  // Liaison des instructions à la table des fonctions + vérifications statiques (inconnue, récursion).
  const bind = (list: ScriptStatement[]) => { for (const st of list) { st.functions = functions; if (st.body) bind(st.body); } };
  Object.values(handlers).forEach((list) => list && bind(list));
  Object.values(keys).forEach(bind);
  Object.values(keysUp).forEach(bind);
  timers.forEach((t) => bind(t.statements));
  own.forEach((n) => bind(functions.byName.get(n)!.statements));
  const withBodies = (list: ScriptStatement[]): ScriptStatement[] => list.flatMap((st) => (st.body ? [st, ...withBodies(st.body)] : [st]));
  const calls = (list: ScriptStatement[]) => withBodies(list).flatMap((st) => calledFunctionNames(st, names).map((target) => ({ target: target.toLocaleLowerCase(), line: st.line })));
  const unknown = (list: ScriptStatement[]) => { for (const c of calls(list)) if (!functions.byName.has(c.target) && !diagnostics.some((d) => d.line === c.line)) diagnostics.push({ line: c.line, message: `Fonction inconnue : « ${c.target} ». Déclarez-la avec : fonction ${c.target} paramètre…` }); };
  Object.values(handlers).forEach((list) => list && unknown(list));
  Object.values(keys).forEach(unknown);
  Object.values(keysUp).forEach(unknown);
  timers.forEach((t) => unknown(t.statements));
  own.forEach((n) => unknown(functions.byName.get(n)!.statements));
  for (const fn of [...own].map((n) => functions.byName.get(n)!)) if (!fn.statements.length && !fn.abstract) diagnostics.push({ line: fn.line, message: `La fonction « ${fn.name} » est vide : ajoutez des commandes sous sa déclaration.` });

  const hasHandlers = Object.values(handlers).some((list) => list && list.length) || timers.some((t) => t.statements.length) || Object.values(keys).some((list) => list.length) || Object.values(keysUp).some((list) => list.length);
  if (!interfaceScope && !diagnostics.length && !hasHandlers) diagnostics.push({ line: 1, message: own.size ? "Aucun événement n'appelle vos fonctions : ajoutez par exemple « quand clic »." : "Ajoutez au moins une commande." });
  return { handlers, keys, keysUp, timers, functions, diagnostics };
}

/** Noms de fonctions appelées par une instruction : « appeler f … », « f … » ou une commande imbriquée (« si … alors f … »). */
function calledFunctionNames(st: ScriptStatement, declared: Set<string>): string[] {
  if (st.command === "call") return st.args[0] && !st.args[0].includes(".") ? [st.args[0]] : [];
  const out: string[] = [];
  st.args.forEach((token, k) => {
    if (st.quoted[k]) return;
    const afterKeyword = k > 0 && !st.quoted[k - 1] && /^(alors|then|sinon|else|autrement|fois|times|x)$/i.test(st.args[k - 1]);
    if (!afterKeyword && !(st.command === "repeat" && k <= 2)) return;
    const low = token.toLocaleLowerCase();
    if (CALL_WORDS.has(low)) { if (st.args[k + 1]) out.push(st.args[k + 1]); }
    else if (declared.has(low)) out.push(token);
  });
  return out;
}

const COMPARATORS = ["=", "==", "!=", "≠", "<", "<=", "≤", ">", ">=", "≥"];

/** Minuteries déclarées par « toutes les 100 ms » dans le script (vide si le script est invalide). */
export function getScriptTimers(source: string, interfaceSource?: string): ScriptTimer[] {
  const parsed = parseComponentScript(source, { interfaceSource });
  return parsed.diagnostics.length ? [] : parsed.timers;
}

/** Touches (normalisées) dont le relâchement est écouté via « quand touche-relachee … » (vide si le script est invalide). */
export function getScriptKeysUp(source: string, interfaceSource?: string): string[] {
  const parsed = parseComponentScript(source, { interfaceSource });
  return parsed.diagnostics.length ? [] : Object.keys(parsed.keysUp).filter((k) => parsed.keysUp[k].length);
}

/** Exécute les commandes liées au relâchement d'une touche (« quand touche-relachee bas »). */
export function runComponentScriptKeyUp(source: string, key: string, host: ScriptHost, interfaceSource?: string): { ok: boolean; error?: string; handled: boolean } {
  const parsed = parseComponentScript(source, { interfaceSource });
  if (parsed.diagnostics.length) return { ok: false, handled: false, error: parsed.diagnostics[0].message };
  const list = parsed.keysUp[normalizeScriptKey(key)];
  if (!list || !list.length) return { ok: true, handled: false };
  return { ...runScriptStatements(list, host), handled: true };
}

/** Touches (normalisées) écoutées par le script via « quand touche … » (vide si le script est invalide). */
export function getScriptKeys(source: string, interfaceSource?: string): string[] {
  const parsed = parseComponentScript(source, { interfaceSource });
  return parsed.diagnostics.length ? [] : Object.keys(parsed.keys).filter((k) => parsed.keys[k].length);
}

/** Exécute les commandes liées à une touche du clavier (« quand touche espace »). `key` = KeyboardEvent.key. */
export function runComponentScriptKey(source: string, key: string, host: ScriptHost, interfaceSource?: string): { ok: boolean; error?: string; handled: boolean } {
  const parsed = parseComponentScript(source, { interfaceSource });
  if (parsed.diagnostics.length) return { ok: false, handled: false, error: parsed.diagnostics[0].message };
  const list = parsed.keys[normalizeScriptKey(key)];
  if (!list || !list.length) return { ok: true, handled: false };
  return { ...runScriptStatements(list, host), handled: true };
}

/** Exécute le code de l'interface (variables globales, « quand chargement ») à l'affichage de l'interface. */
export function runInterfaceScript(interfaceSource: string, host: ScriptHost, event: "load" | "close" = "load"): { ok: boolean; error?: string; pending?: Promise<{ ok: boolean; error?: string }> } {
  if (!interfaceSource.trim()) return { ok: true };
  const parsed = parseComponentScript(interfaceSource, { scope: "interface" });
  if (parsed.diagnostics.length) {
    const message = `Code de l'interface : ligne ${parsed.diagnostics[0].line} — ${parsed.diagnostics[0].message}`;
    host.notify(message, "error");
    return { ok: false, error: message };
  }
  return runScriptStatements(parsed.handlers[event] || [], host);
}

/** Exécute le gestionnaire de l'événement donné. Retourne l'erreur éventuelle (déjà notifiée à l'hôte). */
export function runComponentScriptSource(source: string, eventName: ScriptEventName, host: ScriptHost, interfaceSource?: string): { ok: boolean; error?: string } {
  const parsed = parseComponentScript(source, { interfaceSource });
  if (parsed.diagnostics.length) {
    const d = parsed.diagnostics[0];
    const message = `Script : ligne ${d.line} — ${d.message}`;
    host.notify(message, "error");
    return { ok: false, error: message };
  }
  return runScriptStatements(parsed.handlers[eventName] || [], host);
}

function failure(error: unknown, host: ScriptHost): { ok: false; error: string } {
  if (error instanceof ScriptReported) return { ok: false, error: error.message };
  const message = error instanceof ScriptError ? `Script : ligne ${error.line} — ${error.message}` : `Script : ${error instanceof Error ? error.message : String(error)}`;
  host.notify(message, "error");
  return { ok: false, error: message };
}

/**
 * Exécute les commandes dans l'ordre. Une commande asynchrone (« requete ») suspend la suite du script :
 * le résultat porte alors `pending`, une promesse résolue quand tout le script est terminé.
 */
export function runScriptStatements(statements: ScriptStatement[], host: ScriptHost): { ok: boolean; error?: string; pending?: Promise<{ ok: boolean; error?: string }> } {
  if (statements.length > 500) { host.notify("Script trop long (500 commandes maximum par événement).", "error"); return { ok: false, error: "too-long" }; }
  const classTable = statements.find((x) => x.functions?.classes?.size)?.functions;
  if (classTable) host = withObjects(host, classTable);
  for (let i = 0; i < statements.length; i++) {
    try {
      currentLine = statements[i].line;
      const wait = execute(statements[i], host);
      if (wait) {
        const rest = statements.slice(i + 1);
        const pending = wait.then(() => { const r = runScriptStatements(rest, host); return r.pending ?? r; }, (error) => (error instanceof ScriptReturn ? { ok: true } : failure(error, host)));
        return { ok: true, pending };
      }
    } catch (error) {
      if (error instanceof ScriptReturn) return { ok: true };
      return failure(error, host);
    }
  }
  return { ok: true };
}

/** Exécute le corps d'un bloc : une erreur est notifiée une seule fois (ScriptReported), « quitter » ne termine que le corps. */
function runBlock(statements: readonly ScriptStatement[], host: ScriptHost): Promise<void> | void {
  const result = runScriptStatements([...statements], host);
  const fail = (r: { ok: boolean; error?: string }) => { if (!r.ok) throw new ScriptReported(r.error || "Échec dans le corps du bloc."); };
  if (result.pending) return result.pending.then(fail);
  fail(result);
}

function need(st: ScriptStatement, count: number, usage: string) {
  if (st.args.length < count) throw new ScriptError(`Arguments manquants. Syntaxe : ${usage}`, st.line);
}
function target(st: ScriptStatement, host: ScriptHost, name: string): string {
  if (!host.has(name)) throw new ScriptError(`Composant introuvable : « ${name} »`, st.line);
  return name;
}
/** Remplace {Composant} ou {$variable} par sa valeur (les accolades inconnues sont laissées telles quelles). */
function interpolate(text: string, host: ScriptHost): string {
  return text.replace(/\{([^{}]+)\}/g, (whole, raw: string) => {
    const url = /:url$/i.test(raw.trim()); // {ville:url} : valeur encodée pour une adresse web
    const ref = url ? raw.trim().slice(0, -4).trim() : raw.trim();
    if (!host.has(ref)) return whole;
    const value = host.get(ref);
    return url ? encodeURIComponent(value) : value;
  });
}

/** Lit une valeur dans un JSON par chemin (« current.temperature_2m », « daily.time.1 ») ; texte vide si absente. */
export function extractJsonPath(json: string, path: string): string {
  let node: unknown = JSON.parse(json);
  for (const part of path.split(".").map((p) => p.trim()).filter(Boolean)) {
    if (node === null || typeof node !== "object") return "";
    node = Array.isArray(node) ? node[Number(part)] : (node as Record<string, unknown>)[part];
  }
  if (node === undefined || node === null) return "";
  return typeof node === "object" ? JSON.stringify(node) : String(node);
}

/** Table de correspondance « 0:Clair|1,2:Nuageux|51-57:Pluie|*:Autre » : retourne le libellé de la valeur (texte vide si aucun). */
export function lookupTable(value: string, table: string): string {
  const n = Number(value.trim().replace(",", "."));
  let fallback = "";
  for (const entry of table.split("|")) {
    const at = entry.indexOf(":");
    if (at < 0) continue;
    const keys = entry.slice(0, at).trim(); const label = entry.slice(at + 1).trim();
    if (keys === "*") { fallback = label; continue; }
    for (const key of keys.split(",").map((k) => k.trim())) {
      const range = /^(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)$/.exec(key);
      if (range ? Number.isFinite(n) && n >= Number(range[1]) && n <= Number(range[2]) : key === value.trim()) return label;
    }
  }
  return fallback;
}
function toNumber(text: string): number {
  const n = Number(String(text).trim().replace(",", "."));
  return n;
}

function executeNestedCommand(line: number, name: string, args: string[], quoted: boolean[], host: ScriptHost, functions?: ScriptFunctionTable): Promise<void> | void {
  const normalized = name.replace(/:$/, "").toLocaleLowerCase();
  const id = resolveScriptCommand(normalized);
  if (id && !CONTROL_COMMANDS.has(id)) { const variant = resolveMessageType(normalized); return execute({ line, command: id, args, quoted, functions, ...(variant ? { variant } : {}) }, host); }
  if (!id && functions?.byName.has(normalized)) return execute({ line, command: "call", args: [normalized, ...args], quoted: [true, ...quoted], functions }, host);
  if (!id && METHOD_REF.test(name) && functions?.methodNames?.has(METHOD_REF.exec(name)![2].toLocaleLowerCase())) return execute({ line, command: "call", args: [name, ...args], quoted: [true, ...quoted], functions }, host);
  const library = !id ? findLibraryCommand(normalized) : undefined;
  if (!library) throw new ScriptError(`Commande imbriquée inconnue ou interdite : « ${name} »`, line);
  const diagnostics: ScriptDiagnostic[] = [];
  const expanded = expandLibraryCommand(library, normalized, args.map((text, i) => ({ text, quoted: quoted[i] ?? false })), line, diagnostics);
  if (diagnostics.length) throw new ScriptError(diagnostics[0].message, line);
  for (const e of expanded) e.functions = functions;
  const result = runScriptStatements(expanded, host);
  if (result.pending) return result.pending.then((r) => { if (!r.ok) throw new ScriptError(r.error || "Échec de la commande de bibliothèque.", line); });
  if (!result.ok) throw new ScriptError(result.error || "Échec de la commande de bibliothèque.", line);
}

/** Valeur d'un argument d'appel : nombre littéral, composant / $variable (sans guillemets), sinon texte avec {…} remplacés. */
function argumentValue(raw: string, quoted: boolean, host: ScriptHost): string {
  if (!quoted && NUMERIC_LITERAL.test(raw)) return raw;
  return host.has(raw) ? host.get(raw) : interpolate(raw, host);
}

// ───────────────────────── Objets (classes dans le code des composants) ─────────────────────────
/** Classes dont une méthode est en cours d'exécution (la plus récente en dernier) : sert aux contrôles prive / protege. */
const classStack: string[] = [];
let currentLine = 0;
const WRAPPED = Symbol("berkios-objects");

const classOf = (table: ScriptFunctionTable | undefined, name: string): ScriptClass | undefined => table?.classes?.get(name.toLocaleLowerCase());
const chainOf = (table: ScriptFunctionTable, cls: ScriptClass): ScriptClass[] => {
  const out: ScriptClass[] = [];
  for (let cur: ScriptClass | undefined = cls; cur && out.length < 50; cur = cur.parent ? classOf(table, cur.parent) : undefined) out.unshift(cur);
  return out;
};
const isSubclassOf = (table: ScriptFunctionTable, name: string, ancestor: string): boolean => {
  const cls = classOf(table, name);
  return Boolean(cls) && chainOf(table, cls!).some((c) => c.name.toLocaleLowerCase() === ancestor.toLocaleLowerCase());
};
const objectClassName = (ref: string): string => ref.slice(OBJ_PREFIX.length, ref.lastIndexOf("#"));
/** Noms (minuscules) de toutes les interfaces d'une classe : les siennes, celles de ses parents, et celles qu'elles étendent. */
function interfaceClosure(classes: Map<string, ScriptClass> | undefined, cls: ScriptClass): Set<string> {
  const out = new Set<string>(); const pending: string[] = [];
  for (let cur: ScriptClass | undefined = cls, guard = 0; cur && guard < 50; cur = cur.parent ? classes?.get(cur.parent.toLocaleLowerCase()) : undefined, guard++) pending.push(...cur.interfaces);
  for (let k = 0; k < pending.length; k++) { // parcours en largeur : ordre stable (la classe d'abord, puis ses parents ; sert à choisir une méthode par défaut)
    const name = pending[k].toLocaleLowerCase();
    if (out.has(name)) continue;
    out.add(name);
    const iface = classes?.get(name);
    if (iface?.isInterface) pending.push(...iface.interfaces);
  }
  return out;
}
/** Vrai si la classe est `ancestor`, en hérite, ou implémente l'interface `ancestor`. */
const isInstanceOfName = (table: ScriptFunctionTable, cls: ScriptClass, ancestor: string): boolean =>
  isSubclassOf(table, cls.name, ancestor) || interfaceClosure(table.classes, cls).has(ancestor.toLocaleLowerCase());
function findProperty(table: ScriptFunctionTable, cls: ScriptClass, name: string, wantStatic = false): ScriptProperty | undefined {
  for (const c of [...chainOf(table, cls)].reverse()) { const p = c.properties.find((x) => !x.contract && x.static === wantStatic && x.name.toLocaleLowerCase() === name.toLocaleLowerCase()); if (p) return p; }
  return undefined;
}
function findMethod(table: ScriptFunctionTable, cls: ScriptClass, name: string): ScriptFunction | undefined {
  for (const c of [...chainOf(table, cls)].reverse()) { const fn = table.byName.get(`${c.name}.${name}`.toLocaleLowerCase()); if (fn) return fn; }
  // Méthode par défaut d'une interface (la classe et ses parents ont priorité).
  for (const iname of interfaceClosure(table.classes, cls)) { const fn = table.byName.get(`${table.classes?.get(iname)?.name ?? iname}.${name}`.toLocaleLowerCase()); if (fn && !fn.abstract) return fn; }
  return undefined;
}
function checkVisibility(table: ScriptFunctionTable, visibility: string | undefined, owner: string, what: string): void {
  if (!visibility || visibility === "public") return;
  const ctx = classStack[classStack.length - 1];
  const allowed = visibility === "private" ? ctx?.toLocaleLowerCase() === owner.toLocaleLowerCase() : Boolean(ctx) && isSubclassOf(table, ctx!, owner);
  if (!allowed) throw new ScriptError(`${what} est ${visibility === "private" ? "privé (réservé à la classe « " + owner + " »)" : "protégé (réservé à « " + owner + " » et ses classes filles)"}.`, currentLine);
}
const staticKey = (owner: string, field: string) => `$static:${owner}.${field}`;

/** Initialise (une fois) les champs statiques d'une classe et de ses parents. */
function ensureStatics(host: ScriptHost, table: ScriptFunctionTable, cls: ScriptClass): void {
  for (const c of chainOf(table, cls)) {
    const marker = `$static:${c.name}.#init`;
    if (host.get(marker) === "1") continue;
    host.set(marker, "1");
    for (const f of c.fields) if (f.static) host.set(staticKey(c.name, f.name), f.value === "" && !f.quoted ? "" : argumentValue(f.value, f.quoted, host));
  }
}

/** Enveloppe l'hôte : `$objet.champ`, `$self.champ` et `Classe.champ` (statique) deviennent des variables stockées sous la référence de l'objet. */
function withObjects(host: ScriptHost, table: ScriptFunctionTable): ScriptHost {
  if (!table.classes?.size || (host as unknown as Record<symbol, unknown>)[WRAPPED]) return host;
  type Resolved = { key: string } | { property: ScriptProperty; self: string | null };
  const resolve = (ref: string): Resolved | null => {
    if (!ref.startsWith("$") || !ref.includes(".")) return null;
    const parts = ref.slice(1).split(".");
    if (parts.length < 2 || parts.some((x) => !x)) return null;
    const head = host.get(`$${parts[0]}`);
    let object = "";
    let at = 1;
    if (head.startsWith(OBJ_PREFIX)) object = head;
    else {
      const cls = classOf(table, parts[0]);
      if (!cls || host.get(`$${parts[0]}`) !== "") return null;
      ensureStatics(host, table, cls);
      const owner = [...chainOf(table, cls)].reverse().find((c) => c.fields.some((f) => f.static && f.name.toLocaleLowerCase() === parts[1].toLocaleLowerCase()));
      if (!owner) {
        const sprop = findProperty(table, cls, parts[1], true);
        if (!sprop) throw new ScriptError(`La classe « ${cls.name} » n'a pas de champ statique « ${parts[1]} ».`, currentLine);
        if (parts.length === 2) return { property: sprop, self: null };
        object = readProperty(sprop, null); at = 2;
        if (!object.startsWith(OBJ_PREFIX)) throw new ScriptError(`« ${parts.slice(0, 2).join(".")} » n'est pas un objet.`, currentLine);
      } else {
      const field = owner.fields.find((f) => f.static && f.name.toLocaleLowerCase() === parts[1].toLocaleLowerCase())!;
      checkVisibility(table, field.visibility, owner.name, `Le champ statique « ${field.name} »`);
      const key = staticKey(owner.name, field.name);
      if (parts.length === 2) return { key };
      object = host.get(key); at = 2;
      if (!object.startsWith(OBJ_PREFIX)) throw new ScriptError(`« ${parts.slice(0, 2).join(".")} » n'est pas un objet.`, currentLine);
      }
    }
    for (; at < parts.length; at++) {
      const cls = classOf(table, objectClassName(object));
      if (!cls) throw new ScriptError(`Classe inconnue pour l'objet « ${object} ».`, currentLine);
      const owner = [...chainOf(table, cls)].reverse().find((c) => c.fields.some((f) => !f.static && f.name.toLocaleLowerCase() === parts[at].toLocaleLowerCase()));
      const property = owner ? undefined : findProperty(table, cls, parts[at]);
      if (property) {
        if (at === parts.length - 1) return { property, self: object };
        object = readProperty(property, object);
        if (!object.startsWith(OBJ_PREFIX)) throw new ScriptError(`« ${parts.slice(0, at + 1).join(".")} » n'est pas un objet.`, currentLine);
        continue;
      }
      if (!owner) throw new ScriptError(`La classe « ${cls.name} » n'a pas de champ « ${parts[at]} ».`, currentLine);
      const field = owner.fields.find((f) => !f.static && f.name.toLocaleLowerCase() === parts[at].toLocaleLowerCase())!;
      checkVisibility(table, field.visibility, owner.name, `Le champ « ${field.name} »`);
      const key = `$${object}.${field.name}`;
      if (at === parts.length - 1) return { key };
      object = host.get(key);
      if (!object.startsWith(OBJ_PREFIX)) throw new ScriptError(`« ${parts.slice(0, at + 1).join(".")} » n'est pas un objet.`, currentLine);
    }
    return null;
  };
  /** Appelle l'accesseur « lire » : la valeur renvoyée est lue dans $resultat, qui est ensuite restauré. */
  const readProperty = (property: ScriptProperty, self: string | null): string => {
    if (!property.getter) throw new ScriptError(`La propriété « ${property.name} » est en écriture seule (aucun accesseur « lire »).`, currentLine);
    checkVisibility(table, property.visibility, property.owner, `La propriété « ${property.name} »`);
    const previous = host.get("$resultat"); host.set("$resultat", "");
    const wait = invokeFunction(table.byName.get(property.getter)!, self === null ? [] : [self], currentLine, proxy, table);
    if (wait) throw new ScriptError("Un accesseur « lire » ne peut pas attendre une opération asynchrone (requête, pause…).", currentLine);
    const value = host.get("$resultat"); host.set("$resultat", previous);
    return value;
  };
  const writeProperty = (property: ScriptProperty, self: string | null, value: string): void => {
    if (!property.setter) throw new ScriptError(`La propriété « ${property.name} » est en lecture seule (aucun accesseur « ecrire »).`, currentLine);
    checkVisibility(table, property.visibility, property.owner, `La propriété « ${property.name} »`);
    const wait = invokeFunction(table.byName.get(property.setter)!, self === null ? [value] : [self, value], currentLine, proxy, table);
    if (wait) throw new ScriptError("Un accesseur « ecrire » ne peut pas attendre une opération asynchrone (requête, pause…).", currentLine);
  };
  const proxy: ScriptHost = new Proxy(host, {
    get(target, prop) {
      if (prop === WRAPPED) return true;
      if (prop === "get") return (ref: string) => { const r = resolve(ref); if (r && "property" in r) return readProperty(r.property, r.self); return target.get(r ? (r as { key: string }).key : ref); };
      if (prop === "set") return (ref: string, value: string) => { const r = resolve(ref); if (r && "property" in r) { writeProperty(r.property, r.self, value); return; } target.set(r ? (r as { key: string }).key : ref, value); };
      if (prop === "has") return (ref: string) => (resolve(ref) ? true : target.has(ref));
      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return proxy;
}

/** Résout « $objet.methode », « Classe.methode » ou « parent.methode » : méthode à exécuter et valeur de $self. */
function resolveMethodCall(st: ScriptStatement, host: ScriptHost, table: ScriptFunctionTable): { fn: ScriptFunction; self: string | null } {
  const m = METHOD_REF.exec(st.args[0])!;
  const head = m[1]; const name = m[2].toLocaleLowerCase();
  let cls: ScriptClass | undefined; let self: string | null = null;
  if (/^(parent|super)$/i.test(head)) {
    const ctx = classStack[classStack.length - 1];
    const current = ctx ? classOf(table, ctx) : undefined;
    if (!current) throw new ScriptError("« parent » s'utilise seulement dans une méthode ou un constructeur.", st.line);
    cls = current.parent ? classOf(table, current.parent) : undefined;
    if (!cls) throw new ScriptError(`La classe « ${current.name} » n'a pas de classe parente.`, st.line);
    self = host.get("$self");
    if (!self.startsWith(OBJ_PREFIX)) throw new ScriptError("« parent » exige un objet courant ($self).", st.line);
  } else if (head.startsWith("$")) {
    const value = host.get(head);
    if (!value.startsWith(OBJ_PREFIX)) throw new ScriptError(`${head} ne contient pas d'objet : créez-le avec « nouveau Classe "${head}" ».`, st.line);
    self = value; cls = classOf(table, objectClassName(value));
    if (!cls) throw new ScriptError(`Classe inconnue pour l'objet ${head}.`, st.line);
  } else {
    cls = classOf(table, head);
    if (!cls) throw new ScriptError(`Classe inconnue : « ${head} ».`, st.line);
  }
  const fn = findMethod(table, cls, name);
  if (!fn) throw new ScriptError(`La classe « ${cls.name} » n'a pas de méthode « ${m[2]} ».`, st.line);
  if (fn.abstract) throw new ScriptError(`La méthode « ${fn.method} » de « ${fn.owner} » est abstraite : elle n'a pas de corps.`, st.line);
  currentLine = st.line;
  checkVisibility(table, fn.visibility, fn.owner!, `La méthode « ${fn.method} »`);
  if (fn.kind === "static") self = null;
  else if (self === null) throw new ScriptError(`« ${fn.method} » est une méthode d'instance : appelez-la sur un objet ($objet.${fn.method}).`, st.line);
  return { fn, self };
}

/** « $objet.est Classe » → 1 / 0 (classe, parent ou interface) ; « $objet.nomclasse » → nom de la classe réelle. Résultat dans $resultat. */
function builtinMethod(st: ScriptStatement, host: ScriptHost, table: ScriptFunctionTable): boolean {
  const m = METHOD_REF.exec(st.args[0])!;
  const name = m[2].toLocaleLowerCase();
  if (!BUILTIN_METHODS.has(name) || !m[1].startsWith("$")) return false;
  const value = host.get(m[1]);
  if (!value.startsWith(OBJ_PREFIX)) return false;
  const cls = classOf(table, objectClassName(value));
  if (!cls || findMethod(table, cls, name)) return false; // une méthode du même nom déclarée par l'utilisateur a priorité
  if (name === "nomclasse" || name === "classname") {
    if (st.args.length !== 1) throw new ScriptError(`« ${m[2]} » n'a pas de paramètre.`, st.line);
    host.set("$resultat", cls.name); return true;
  }
  if (st.args.length !== 2) throw new ScriptError(`Syntaxe : ${m[1]}.${m[2]} NomDeClasse`, st.line);
  const wanted = st.args[1].startsWith("$") && host.get(st.args[1]) !== "" ? host.get(st.args[1]) : st.args[1];
  if (!classOf(table, wanted)) throw new ScriptError(`Classe ou interface inconnue : « ${wanted} ».`, st.line);
  host.set("$resultat", isInstanceOfName(table, cls, classOf(table, wanted)!.name) ? "1" : "0");
  return true;
}

/** Exécute une fonction ou une méthode : valeurs copiées dans les paramètres, variables locales sauvegardées puis restaurées. */
function invokeFunction(fn: ScriptFunction, values: string[], line: number, host: ScriptHost, table: ScriptFunctionTable): Promise<void> | void {
  if (table.depth >= MAX_CALL_DEPTH) throw new ScriptError(`Appels de fonctions trop imbriqués (${MAX_CALL_DEPTH} maximum) : une récursion ne se termine pas ?`, line);
  if (table.depth === 0) table.calls = 0;
  table.calls = (table.calls ?? 0) + 1;
  if (table.calls > MAX_CALLS) throw new ScriptError(`Trop d'appels de fonctions dans une même exécution (${MAX_CALLS} maximum).`, line);
  const saved = fn.locals.map((name) => host.get(name));
  fn.locals.forEach((name) => host.set(name, ""));
  fn.params.forEach((param, i) => host.set(param, values[i]));
  table.depth++;
  if (fn.owner) classStack.push(fn.owner);
  const finish = () => { table.depth--; if (fn.owner) classStack.pop(); fn.locals.forEach((name, i) => host.set(name, saved[i])); };
  const result = runScriptStatements(fn.statements, host);
  const fail = (r: { ok: boolean; error?: string }) => { if (!r.ok) throw new ScriptReported(r.error || `Échec de la fonction « ${fn.name} ».`); };
  if (result.pending) return result.pending.then((r) => { finish(); fail(r); }, (e) => { finish(); throw e; });
  finish();
  fail(result);
}

/** Appelle une fonction ou une méthode : les valeurs sont évaluées d'abord, puis copiées dans les variables $paramètre, puis le corps s'exécute. */
function callFunction(st: ScriptStatement, host: ScriptHost): Promise<void> | void {
  need(st, 1, "appeler nom [valeur …]   ou simplement   nom [valeur …]");
  const table = st.functions;
  if (table && METHOD_REF.test(st.args[0]) && table.classes?.size) {
    host = withObjects(host, table);
    const builtin = builtinMethod(st, host, table);
    if (builtin) return;
    const { fn, self } = resolveMethodCall(st, host, table);
    const given = st.args.slice(1);
    const declared = fn.params.filter((p) => p !== "$self");
    if (given.length !== declared.length) throw new ScriptError(`La méthode « ${fn.owner}.${fn.method} » attend ${declared.length} valeur(s) (${declared.length ? declared.map((p) => p.slice(1)).join(" ") : "aucune valeur"}) : ${given.length} reçue(s).`, st.line);
    const values = given.map((raw, i) => argumentValue(raw, Boolean(st.quoted[i + 1]), host));
    return invokeFunction(fn, self === null ? values : [self, ...values], st.line, host, table);
  }
  const fn = table?.byName.get(st.args[0].toLocaleLowerCase());
  if (!table || !fn) throw new ScriptError(`Fonction inconnue : « ${st.args[0]} »`, st.line);
  const given = st.args.slice(1);
  if (given.length !== fn.params.length) {
    const wanted = fn.params.length ? fn.params.map((p) => p.slice(1)).join(" ") : "aucune valeur";
    throw new ScriptError(`La fonction « ${fn.name} » attend ${fn.params.length} valeur(s) (${wanted}) : ${given.length} reçue(s).`, st.line);
  }
  const values = given.map((raw, i) => argumentValue(raw, Boolean(st.quoted[i + 1]), host));
  return invokeFunction(fn, values, st.line, host, table);
}

/** « nouveau Classe "$objet" [valeurs…] » : crée l'objet (champs initialisés, parent d'abord), puis exécute le constructeur. */
function newObject(st: ScriptStatement, host: ScriptHost): Promise<void> | void {
  need(st, 2, 'nouveau Classe "$objet" [valeurs …]');
  const table = st.functions;
  const cls = classOf(table, st.args[0]);
  if (!table || !cls) throw new ScriptError(`Classe inconnue : « ${st.args[0]} ». Déclarez-la avec « classe ${st.args[0]} ».`, st.line);
  if (cls.isInterface) throw new ScriptError(`« ${cls.name} » est une interface : on ne peut pas l'instancier (créez une classe qui l'implémente).`, st.line);
  if (cls.abstract) throw new ScriptError(`La classe « ${cls.name} » est abstraite : on ne peut pas l'instancier.`, st.line);
  host = withObjects(host, table);
  const dest = st.args[1];
  if (!host.has(dest)) throw new ScriptError(`Variable introuvable : « ${dest} » (écrivez « nouveau ${cls.name} "$nom" »).`, st.line);
  ensureStatics(host, table, cls);
  const values = st.args.slice(2).map((raw, i) => argumentValue(raw, Boolean(st.quoted[i + 2]), host));
  const count = (Number(host.get("$obj:count")) || 0) + 1;
  host.set("$obj:count", String(count));
  const ref = `${OBJ_PREFIX}${cls.name}#${count}`;
  for (const c of chainOf(table, cls)) for (const f of c.fields) if (!f.static) host.set(`$${ref}.${f.name}`, f.value === "" && !f.quoted ? "" : argumentValue(f.value, f.quoted, host));
  host.set(dest, ref);
  const ctor = findMethod(table, cls, "constructeur");
  if (!ctor) { if (values.length) throw new ScriptError(`La classe « ${cls.name} » n'a pas de constructeur : ${values.length} valeur(s) reçue(s).`, st.line); return; }
  const declared = ctor.params.filter((p) => p !== "$self");
  if (values.length !== declared.length) throw new ScriptError(`Le constructeur de « ${cls.name} » attend ${declared.length} valeur(s) (${declared.length ? declared.map((p) => p.slice(1)).join(" ") : "aucune valeur"}) : ${values.length} reçue(s).`, st.line);
  currentLine = st.line;
  checkVisibility(table, ctor.visibility, ctor.owner!, "Le constructeur");
  return invokeFunction(ctor, [ref, ...values], st.line, host, table);
}

/** Exécute une branche « alors … » / « sinon … » d'un message typé. */
function runMessageBranch(st: ScriptStatement, branch: MessageBranch | undefined, host: ScriptHost): Promise<void> | void {
  if (!branch) return;
  return executeNestedCommand(st.line, branch.name, branch.args, branch.quoted, host, st.functions);
}

/**
 * message.info | succes | avertir | erreur | modal | confirmer | demander.
 * Bandeau (synchrone) ou fenêtre de dialogue (le script attend la fermeture). « confirmer » et « demander » écrivent leur réponse
 * dans $reponse (et dans la cible éventuelle), puis exécutent la branche « alors » (Oui / saisie validée) ou « sinon » (Non / annulé).
 */
function runTypedMessage(st: ScriptStatement, host: ScriptHost): Promise<void> | void {
  let spec: MessageSpec;
  try { spec = parseMessageArgs(st.variant!, st.args, st.quoted); }
  catch (error) { throw new ScriptError(error instanceof Error ? error.message : "Message invalide.", st.line); }
  const interactive = spec.kind === "confirm" || spec.kind === "ask";
  const textValue = (raw: string, quoted: boolean) => (!quoted && host.has(raw) ? host.get(raw) : interpolate(raw, host));
  const message = textValue(spec.text, spec.textQuoted) || (interactive ? "" : "Action exécutée !");
  if (spec.kind === "ask" || spec.kind === "confirm") { if (!message.trim()) throw new ScriptError("Texte du message vide.", st.line); }
  const title = spec.title !== undefined ? interpolate(spec.title, host) : defaultMessageTitle(spec.type);
  const writeAnswer = (value: string) => {
    host.set("$reponse", value);
    if (spec.target) host.set(target(st, host, spec.target), value);
  };
  const branch = (ok: boolean) => runMessageBranch(st, ok ? spec.yes : spec.no, host);
  // Un message d'information fermé (OK, Échap ou clic à côté) enchaîne toujours sur « alors » ; seuls confirmer / demander distinguent Oui et Non.
  const answered = (ok: boolean, value: string): Promise<void> | void => {
    if (spec.kind === "confirm") writeAnswer(ok ? "oui" : "non");
    else if (spec.kind === "ask") writeAnswer(ok ? value : "");
    return branch(ok);
  };

  if (!spec.modal) { host.notify(message, spec.kind as "info" | "success" | "warning" | "error"); return branch(true); }

  const okLabel = spec.okLabel ?? (spec.kind === "confirm" ? "Oui" : spec.kind === "ask" ? "Valider" : "OK");
  const cancelLabel = spec.kind === "confirm" ? (spec.cancelLabel ?? "Non") : spec.kind === "ask" ? (spec.cancelLabel ?? "Annuler") : null;
  const defaultValue = "";
  if (host.dialog) {
    return host.dialog({ kind: spec.kind, title, message, okLabel, cancelLabel, danger: spec.danger, defaultValue }).then((r) => answered(!interactive || r.action === "ok", r.value ?? ""));
  }
  // Hôte sans fenêtre de dialogue : on retombe sur les anciennes boîtes, sinon sur un bandeau.
  if (spec.kind === "confirm" && host.confirm) return host.confirm(message).then((ok) => answered(ok, ""));
  if (spec.kind === "ask" && host.ask) return host.ask(message, defaultValue).then((v) => answered(v !== null, v ?? ""));
  if (interactive) throw new ScriptError("Fenêtres de dialogue non prises en charge ici.", st.line);
  host.notify(message, spec.kind as "info" | "success" | "warning" | "error");
  return branch(true);
}

function execute(st: ScriptStatement, host: ScriptHost): Promise<void> | void {
  const a = st.args;
  switch (st.command) {
    case "python": {
      need(st, 1, "python : suivi d'un bloc de code Python indenté");
      if (!host.python) throw new ScriptError("Exécution Python indisponible : démarrez le Bridge BERKIOS et vérifiez Python.", st.line);
      // {{berkios.nom}} (ancienne forme) et $nom (forme directe) : valeur BERKIOS injectée comme littéral Python sûr.
      const pythonCode = substituteBerkiosVariables(
        a[0].replace(/\{\{berkios\.([A-Za-z_$][\w$]*)\}\}/g, (_whole, ref: string) => JSON.stringify(host.has(ref) ? host.get(ref) : "")),
        (variable) => (host.has(variable) ? host.get(variable) : undefined),
      );
      return host.python(pythonCode).then((result) => {
        const stdout = result.stdout || "";
        host.set("$python_sortie", stdout);
        host.set("$python_erreur", result.ok ? (result.stderr || "") : (result.error || result.stderr || "Erreur Python"));
        host.set("$python_ok", result.ok ? "true" : "false");
        // Par défaut, print() devient un message visible. print(..., target="id")
        // met à jour directement le composant ciblé (label, panel, champ, etc.).
        if (stdout.trim()) host.notify(stdout.replace(/\n$/, ""), "info");
        const outputs = result.widget_outputs || [];
        const targetedText = new Map<string, string>();
        for (const output of outputs) {
          if (!output || typeof output.target !== "string" || !output.target.trim()) continue;
          targetedText.set(output.target, output.replace ? (output.text ?? "") : (targetedText.get(output.target) || "") + (output.text ?? ""));
        }
        const opened = targetedText.get("__berkios_open__"); // berkios_open("interface") : après les écritures
        targetedText.delete("__berkios_open__");
        for (const [target, text] of targetedText) host.set(target, text);
        if (opened) host.goto?.(opened);
        // Les variables Python simples (texte, nombre, booléen) créées ou modifiées deviennent des variables BERKIOS : $nom.
        // (seulement pour le Python écrit en ligne : un bloc « python: » explicite garde l'ancien comportement.)
        for (const [name, value] of a[1] === "inline" ? Object.entries(result.exports || {}) : []) {
          if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(name)) continue;
          host.set(`$${name}`, typeof value === "boolean" ? (value ? "true" : "false") : String(value));
        }
        if (!result.ok) throw new ScriptError(result.error || "Échec de l'exécution Python.", st.line);
      });
    }
    case "message":
      if (st.variant) return runTypedMessage(st, host);
      host.notify(interpolate(a.join(" "), host) || "Action exécutée !"); return;
    case "set": need(st, 2, 'set "Cible" "Valeur"'); host.set(target(st, host, a[0]), interpolate(a.slice(1).join(" "), host)); return;
    case "return": throw new ScriptReturn();
    case "give": {
      // « renvoyer valeur » : place la valeur dans $resultat puis termine la fonction (ou l'événement hors fonction).
      if (a.length) host.set("$resultat", a.length === 1 ? argumentValue(a[0], st.quoted[0], host) : interpolate(a.join(" "), host));
      throw new ScriptReturn();
    }
    case "call": return callFunction(st, host);
    case "new": return newObject(st, host);
    case "local": {
      need(st, 1, "local nom [valeur]");
      host.set(a[0].startsWith("$") ? a[0] : `$${a[0]}`, a.length > 1 ? argumentValue(a[1], st.quoted[1], host) : "");
      return;
    }
    case "audio": {
      need(st, 1, 'audio jouer | pause | basculer | arreter | volume 50 | avancer 10 | reculer 10 | position 30 | source "Fichier ou URL"');
      const sub = AUDIO_ACTIONS[a[0].toLocaleLowerCase()];
      if (!sub) throw new ScriptError(`Action audio inconnue « ${a[0]} » (jouer, pause, basculer, arreter, volume, position, avancer, reculer, source, boucle)`, st.line);
      if (!host.audio) throw new ScriptError("Audio non pris en charge ici.", st.line);
      const rest = a.slice(1);
      if (sub === "source") { need(st, 2, 'audio source "Fichier ou URL"'); host.audio(sub, rest.join(" ")); return; }
      const raw = rest.join(" ");
      host.audio(sub, rest.length === 1 && host.has(raw) ? host.get(raw) : interpolate(raw, host)); return;
    }
    case "video": {
      need(st, 1, 'video jouer | pause | basculer | arreter | volume 50 | position 30 | avancer 10 | reculer 10 | vitesse 1.5 | muet oui | boucle oui | plein-ecran | source "Fichier ou URL"');
      const sub = resolveVideoAction(a[0]);
      if (!sub) throw new ScriptError(`Action vidéo inconnue « ${a[0]} » (jouer, pause, basculer, arreter, volume, position, avancer, reculer, vitesse, muet, boucle, plein-ecran, source)`, st.line);
      if (!host.video) throw new ScriptError("Vidéo non prise en charge ici.", st.line);
      const rest = a.slice(1);
      if (sub === "source") { need(st, 2, 'video source "Fichier, composant ou URL"'); host.video(sub, rest.join(" ")); return; }
      const raw = rest.join(" ");
      host.video(sub, rest.length === 1 && host.has(raw) ? host.get(raw) : interpolate(raw, host)); return;
    }
    case "pdf": {
      need(st, 1, 'pdf nouveau "Titre" | titre "…" | texte "…" | tableau "A;B|1;2" | recu "Commerce" "N°" "Article;Qté;Prix|…" | ticket … | apercu | imprimer | partager | telecharger "nom.pdf"');
      if (!host.pdf) throw new ScriptError("Génération de PDF non prise en charge ici.", st.line);
      const action = a[0].toLocaleLowerCase();
      const values = a.slice(1).map((raw, i) => argumentValue(raw, st.quoted[i + 1] ?? false, host));
      while (values.length && values[values.length - 1] === "") values.pop();
      const wantsTarget = /^(pages|pagecount|generer|build|generate)$/.test(action) || (/^(apercu|preview)$/.test(action) && a.length > 1);
      const destRef = wantsTarget && a[1] ? a[1] : "";
      const out = host.pdf(destRef && /^(apercu|preview)$/.test(action) ? "apercu-url" : action, wantsTarget ? [] : values);
      const store = (v: string | void) => { if (destRef && v !== undefined && v !== null) host.set(target(st, host, destRef), String(v)); };
      if (out && typeof (out as Promise<unknown>).then === "function") return (out as Promise<string | void>).then(store, (e) => { throw new ScriptError(e instanceof Error ? e.message : "Échec de la commande pdf.", st.line); });
      store(out as string | void); return;
    }
    case "request": {
      need(st, 2, 'requete "https://…" "$reponse"');
      if (!host.request) throw new ScriptError("Requêtes réseau non prises en charge ici.", st.line);
      const url = interpolate(a[0], host); const dest = target(st, host, a[1]);
      return host.request(url).then((text) => { host.set(dest, text); }, (error) => { throw new ScriptError(error instanceof Error ? error.message : "Requête impossible.", st.line); });
    }
    case "extract": {
      need(st, 3, 'extraire "$reponse" "chemin.dans.le.json" "$cible"');
      const source = host.has(a[0]) ? host.get(a[0]) : a[0]; const dest = target(st, host, a[2]);
      try { host.set(dest, extractJsonPath(source, interpolate(a[1], host))); }
      catch { throw new ScriptError("La réponse n'est pas un JSON valide.", st.line); }
      return;
    }
    case "map": {
      need(st, 3, 'associer "$code" "$cible" "0:Clair|1,2:Nuageux|*:Autre"');
      const value = host.has(a[0]) ? host.get(a[0]) : a[0]; const dest = target(st, host, a[1]);
      host.set(dest, lookupTable(value, a.slice(2).join(" "))); return;
    }
    case "goto": {
      need(st, 1, 'aller "Interface"');
      if (!host.goto) throw new ScriptError("Navigation non prise en charge ici.", st.line);
      host.goto(a.join(" ")); return;
    }
    case "store": {
      need(st, 2, 'stocker "clé" "Cible"');
      if (!host.store) throw new ScriptError("Mémorisation non prise en charge ici.", st.line);
      host.store(interpolate(a[0], host), host.has(a[1]) ? host.get(a[1]) : interpolate(a.slice(1).join(" "), host)); return;
    }
    case "recall": {
      need(st, 2, 'lire "clé" "Cible" ["valeur par défaut"]');
      if (!host.recall) throw new ScriptError("Mémorisation non prise en charge ici.", st.line);
      host.set(target(st, host, a[1]), host.recall(interpolate(a[0], host)) ?? (a[2] ?? "")); return;
    }
    case "increment": case "decrement": {
      need(st, 1, `${st.command} "Cible" 1`);
      const t = target(st, host, a[0]); const step = a[1] === undefined ? 1 : toNumber(a[1]);
      const current = toNumber(host.get(t) || "0");
      if (!Number.isFinite(step) || !Number.isFinite(current)) throw new ScriptError("La valeur et le pas doivent être numériques.", st.line);
      host.set(t, formatNumber(current + (st.command === "increment" ? step : -step))); return;
    }
    case "show": case "hide": case "toggle": need(st, 1, `${st.command} "Cible"`); host.visibility(target(st, host, a[0]), st.command as "show" | "hide" | "toggle"); return;
    case "open": need(st, 1, 'open "Interface ou lien"'); host.open(a.join(" ")); return;
    case "calculate": {
      need(st, 4, 'calculate "Résultat" "A" * "B"');
      const [res, left, op, right] = a;
      const x = toNumber(host.get(target(st, host, left))); const y = toNumber(host.get(target(st, host, right)));
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new ScriptError("Vérifiez les deux nombres.", st.line);
      const o = ({ "+": "+", "-": "-", "−": "-", "*": "*", "×": "*", "x": "*", "/": "/", "÷": "/" } as Record<string, string>)[op];
      if (!o) throw new ScriptError(`Opérateur non pris en charge : ${op}`, st.line);
      if (o === "/" && y === 0) throw new ScriptError("Division par zéro", st.line);
      host.set(target(st, host, res), formatNumber(o === "+" ? x + y : o === "-" ? x - y : o === "*" ? x * y : x / y)); return;
    }
    case "append": need(st, 2, 'append "Cible" "texte"'); { const t = target(st, host, a[0]); host.set(t, host.get(t) + interpolate(a.slice(1).join(" "), host)); } return;
    case "clear": need(st, 1, 'clear "Cible"'); host.set(target(st, host, a[0]), ""); return;
    case "backspace": { need(st, 1, 'backspace "Cible"'); const t = target(st, host, a[0]); host.set(t, Array.from(host.get(t)).slice(0, -1).join("")); return; }
    case "rotate": { need(st, 1, 'rotate "Cible"'); const t = target(st, host, a[0]); const chars = Array.from(host.get(t)); if (chars.length > 1) host.set(t, chars.slice(1).concat(chars[0]).join("")); return; }
    case "stop": host.stop?.(); return;
    case "advance": case "retreat": case "up": case "down": {
      const usage = `${st.command === "advance" ? "avancer" : st.command === "retreat" ? "reculer" : st.command === "up" ? "monter" : "descendre"} "Cible" [pixels]`;
      need(st, 1, usage);
      const t = target(st, host, a[0]); const n = a[1] === undefined ? 10 : toNumber(a[1]);
      if (!Number.isFinite(n)) throw new ScriptError("Le déplacement doit être un nombre de pixels.", st.line);
      if (!host.move) throw new ScriptError("Déplacement non pris en charge ici.", st.line);
      host.move(t, st.command === "advance" ? n : st.command === "retreat" ? -n : 0, st.command === "up" ? -n : st.command === "down" ? n : 0); return;
    }
    case "move": {
      need(st, 2, 'deplacer "Cible" dx [dy]');
      const t = target(st, host, a[0]); const dx = toNumber(a[1]); const dy = a[2] === undefined ? 0 : toNumber(a[2]);
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) throw new ScriptError("dx et dy doivent être des nombres de pixels.", st.line);
      if (!host.move) throw new ScriptError("Déplacement non pris en charge ici.", st.line);
      host.move(t, dx, dy); return;
    }
    case "place": {
      need(st, 3, 'placer "Cible" x y');
      const t = target(st, host, a[0]); const x = toNumber(a[1]); const y = toNumber(a[2]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new ScriptError("x et y doivent être des nombres de pixels.", st.line);
      if (!host.place) throw new ScriptError("Positionnement non pris en charge ici.", st.line);
      host.place(t, x, y); return;
    }
    case "if": {
      const t = target(st, host, a[0]); const left = host.get(t);
      // Opérande de droite : texte entre guillemets, nombre, ou composant / $variable sans guillemets (comparaison en texte).
      const rightIsRef = !st.quoted[2] && host.has(a[2]);
      const right = rightIsRef ? host.get(a[2]) : interpolate(a[2], host);
      const ok = compareValues(left, a[1], right, rightIsRef, Boolean(st.quoted[2]));
      if (ok) { const nested = a.slice(4); return executeNestedCommand(st.line, nested[0], nested.slice(1), st.quoted.slice(5), host, st.functions); }
      return;
    }
    case "evaluate": {
      need(st, 2, 'evaluate "Expression" "Résultat" [silent]');
      const silent = a.slice(2).some((w) => /^(silent|silencieux|silencieuse)$/i.test(w));
      const expression = host.has(a[0]) ? host.get(a[0]) : interpolate(a[0], host);
      const resultTarget = target(st, host, a[1]);
      const resolve = (name: string) => (host.has(name) ? host.get(name) : "");
      if (silent) {
        if (!expression.trim()) { host.set(resultTarget, "0"); return; }
        try { host.set(resultTarget, formatNumber(evaluateExpression(expression, resolve))); } catch { host.set(resultTarget, "…"); }
        return;
      }
      try { host.set(resultTarget, formatNumber(evaluateExpression(expression, resolve))); }
      catch (error) { throw new ScriptError(error instanceof Error ? error.message : "Expression invalide.", st.line); }
      return;
    }
    default: return runExtraCommand(st, host);
  }
}

// ───────────────────────── Commandes v0.7.76 (voir component-script-commands.ts) ─────────────────────────
const NUMERIC_LITERAL = /^[+-]?\d+(?:[.,]\d+)?$/;
/** Compare deux valeurs : numériquement si les deux sont des nombres (et que la droite est un littéral), sinon en texte. */
function compareValues(left: string, op: string, right: string, rightIsRef: boolean, rightQuoted: boolean): boolean {
  // « oui » / « non » se comparent avec true / false / vrai / faux : si "$reponse" = oui … fonctionne aussi après « confirmer ».
  const bl = booleanWord(left), br = booleanWord(right);
  if (bl !== undefined && br !== undefined && ["=", "==", "!=", "≠"].includes(op)) return (bl === br) === (op === "=" || op === "==");
  const x = toNumber(left), y = toNumber(right);
  const numeric = !rightIsRef && !rightQuoted && left.trim() !== "" && Number.isFinite(x) && Number.isFinite(y);
  const cmp = numeric ? x - y : left < right ? -1 : left > right ? 1 : 0;
  return ({ "=": cmp === 0, "==": cmp === 0, "!=": cmp !== 0, "≠": cmp !== 0, "<": cmp < 0, "<=": cmp <= 0, "≤": cmp <= 0, ">": cmp > 0, ">=": cmp >= 0, "≥": cmp >= 0 } as Record<string, boolean>)[op] ?? false;
}

function runExtraCommand(st: ScriptStatement, host: ScriptHost): Promise<void> | void {
  const def = EXTRA_COMMAND_BY_ID.get(st.command);
  if (!def) throw new ScriptError(`Commande non prise en charge : ${st.command}`, st.line);
  const a = st.args;
  const arg = (i: number): string => { if (a[i] === undefined) throw new ScriptError(`Arguments manquants. Syntaxe : ${def.usage}`, st.line); return a[i]; };
  const value = (i: number): string => {
    const raw = arg(i);
    if (!st.quoted[i] && NUMERIC_LITERAL.test(raw)) return raw; // « 2 » est un nombre, jamais un composant dont le libellé serait « 2 »
    return host.has(raw) ? host.get(raw) : interpolate(raw, host);
  };
  const ctx: CommandContext = {
    line: st.line, args: a, quoted: st.quoted, host,
    fail: (message) => { throw new ScriptError(message, st.line); },
    need: (count) => need(st, count, def.usage),
    target: (i) => target(st, host, arg(i)),
    value,
    values: (from) => a.slice(from).map((_, k) => value(from + k)),
    number: (i, label = "La valeur") => {
      const text = value(i); const n = Number(String(text).replace(/[\s\u00a0\u202f]/g, "").replace(",", "."));
      if (text.trim() === "" || !Number.isFinite(n)) throw new ScriptError(`${label} doit être un nombre (reçu « ${text} »).`, st.line);
      return n;
    },
    text: (i) => interpolate(arg(i), host),
    write: (i, v) => host.set(target(st, host, arg(i)), v),
    format: formatNumber,
    nested: (i) => executeNestedCommand(st.line, arg(i), a.slice(i + 1), st.quoted.slice(i + 1), host, st.functions),
    body: st.body,
    runBody: (extra) => runBlock(st.body ?? [], extra ? Object.assign(Object.create(host) as ScriptHost, extra) : host),
    knownCommand: (name) => { const n = name.replace(/:$/, "").toLocaleLowerCase(); return Boolean(resolveScriptCommand(n) || findLibraryCommand(n) || st.functions?.byName.has(n) || (METHOD_REF.test(name) && st.functions?.methodNames?.has(METHOD_REF.exec(name)![2].toLocaleLowerCase()))); },
    condition: (i) => {
      const op = arg(i + 1); arg(i + 2);
      if (!COMPARATORS.includes(op)) throw new ScriptError(`Comparateur inconnu « ${op} » (= != < <= > >=)`, st.line);
      const left = host.has(arg(i)) ? host.get(arg(i)) : interpolate(arg(i), host);
      const rightIsRef = !st.quoted[i + 2] && host.has(a[i + 2]);
      const right = rightIsRef ? host.get(a[i + 2]) : interpolate(a[i + 2], host);
      return compareValues(left, op, right, rightIsRef, Boolean(st.quoted[i + 2]));
    },
  };
  return def.run(ctx);
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return "Erreur";
  const rounded = Number(value.toPrecision(12));
  return String(Math.abs(rounded) < 1e-12 ? 0 : rounded);
}

/**
 * Évalue une expression arithmétique (sans eval). Angles en degrés. Les parenthèses ouvertes sont refermées automatiquement.
 * v0.7.115 (MyGame) : variables « $nom » (résolues par `resolve`), comparaisons (< <= > >= == !=) qui donnent 1 ou 0,
 * opérateurs logiques && || !, et fonctions min(a;b) max(a;b) floor ceil round sign int (le « ; » sépare les arguments,
 * la virgule restant le séparateur décimal français).
 */
export function evaluateExpression(source: string, resolve?: (name: string) => string): number {
  let normalized = source.replaceAll("×", "*").replaceAll("÷", "/").replaceAll("−", "-").replaceAll("π", "pi").replaceAll("√", "sqrt").replaceAll("≤", "<=").replaceAll("≥", ">=").replaceAll("≠", "!=").replaceAll(",", ".");
  const opens = (normalized.match(/\(/g) || []).length - (normalized.match(/\)/g) || []).length;
  if (opens > 0) normalized += ")".repeat(opens);
  const tokens = normalized.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|\$[\p{L}_][\p{L}\p{N}_]*|[a-zA-Z]+|<=|>=|==|!=|&&|\|\||[()+\-*/%^<>!;]/gu) || [];
  if (tokens.join("") !== normalized.replace(/\s+/g, "")) throw new Error("Caractère non reconnu");
  let i = 0;
  const peek = () => tokens[i] || "";
  const take = () => tokens[i++] || "";
  const NUM = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  const FUNCS = ["sin", "cos", "tan", "sqrt", "log", "ln", "abs", "floor", "ceil", "round", "sign", "int", "min", "max"];
  const primary = (): number => {
    const token = take();
    if (!token) throw new Error("Expression incomplète");
    if (token === "(") { const n = or(); if (take() !== ")") throw new Error("Parenthèse fermante manquante"); return n; }
    if (NUM.test(token)) return Number(token);
    if (token.startsWith("$")) {
      if (!resolve) throw new Error(`Variable non disponible ici : ${token}`);
      const raw = resolve(token).trim().replace(/\s/g, "").replace(",", ".");
      const n = raw === "" ? NaN : Number(raw);
      if (!Number.isFinite(n)) throw new Error(`La variable ${token} n'est pas un nombre (reçu « ${resolve(token)} »).`);
      return n;
    }
    if (token === "pi") return Math.PI;
    if (token === "e") return Math.E;
    if (FUNCS.includes(token)) {
      if (take() !== "(") throw new Error(`Parenthèse attendue après ${token}`);
      const arg = or();
      if (token === "min" || token === "max") {
        if (take() !== ";") throw new Error(`${token}(a;b) attend deux valeurs séparées par « ; »`);
        const other = or(); if (take() !== ")") throw new Error("Parenthèse fermante manquante");
        return token === "min" ? Math.min(arg, other) : Math.max(arg, other);
      }
      if (take() !== ")") throw new Error("Parenthèse fermante manquante");
      if (token === "sqrt") { if (arg < 0) throw new Error("Racine carrée négative"); return Math.sqrt(arg); }
      if (token === "log") { if (arg <= 0) throw new Error("log exige un nombre positif"); return Math.log10(arg); }
      if (token === "ln") { if (arg <= 0) throw new Error("ln exige un nombre positif"); return Math.log(arg); }
      if (token === "abs") return Math.abs(arg);
      if (token === "floor") return Math.floor(arg);
      if (token === "ceil") return Math.ceil(arg);
      if (token === "round") return Math.round(arg);
      if (token === "sign") return Math.sign(arg);
      if (token === "int") return Math.trunc(arg);
      const rad = arg * Math.PI / 180;
      const trig = token === "sin" ? Math.sin(rad) : token === "cos" ? Math.cos(rad) : Math.tan(rad);
      return Number(trig.toPrecision(12)); // sin(30) = 0,5 et non 0,49999999999999994
    }
    throw new Error(`Valeur inconnue : ${token}`);
  };
  const power = (): number => { const n = primary(); if (peek() === "^") { take(); return Math.pow(n, unary()); } return n; };
  const unary = (): number => { if (peek() === "+") { take(); return unary(); } if (peek() === "-") { take(); return -unary(); } if (peek() === "!") { take(); return unary() === 0 ? 1 : 0; } return power(); };
  const mul = (): number => {
    let n = unary();
    while (["*", "/", "%"].includes(peek())) {
      const op = take(); const r = unary();
      if ((op === "/" || op === "%") && r === 0) throw new Error("Division par zéro");
      n = op === "*" ? n * r : op === "/" ? n / r : n % r;
    }
    return n;
  };
  const add = (): number => { let n = mul(); while (["+", "-"].includes(peek())) { const op = take(); const r = mul(); n = op === "+" ? n + r : n - r; } return n; };
  const compare = (): number => {
    let n = add();
    while (["<", "<=", ">", ">=", "==", "!="].includes(peek())) {
      const op = take(); const r = add();
      n = (op === "<" ? n < r : op === "<=" ? n <= r : op === ">" ? n > r : op === ">=" ? n >= r : op === "==" ? n === r : n !== r) ? 1 : 0;
    }
    return n;
  };
  const and = (): number => { let n = compare(); while (peek() === "&&") { take(); const r = compare(); n = n !== 0 && r !== 0 ? 1 : 0; } return n; };
  const or = (): number => { let n = and(); while (peek() === "||") { take(); const r = and(); n = n !== 0 || r !== 0 ? 1 : 0; } return n; };
  if (!tokens.length) return 0;
  const result = or();
  if (i < tokens.length) throw new Error(`Élément inattendu : ${peek()}`);
  if (!Number.isFinite(result)) throw new Error("Résultat non défini");
  const rounded = Number(result.toPrecision(12));
  return Math.abs(rounded) < 1e-12 ? 0 : rounded;
}
