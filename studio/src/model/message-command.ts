// BERKIOS CODE v0.7.116 — messages typés : message.info, message.confirmer, message.modal…
// Module pur (sans DOM) : décrit la syntaxe de la commande « message » et la transforme en une description
// que l'interpréteur exécute. Le runtime Dart (berkios_script.dart) applique exactement les mêmes règles.
//
//   message "Bonjour"                                    bandeau d'information (syntaxe historique, inchangée)
//   message.modal "Bienvenue"                            fenêtre de dialogue (modal)
//   message.succes "Enregistré"                          fenêtre de succès (modale) ; « bandeau » pour un simple bandeau
//   message.avertir "Stock bas" modal                    avertissement dans une fenêtre
//   message.erreur "Échec" titre "Paiement"              erreur avec un titre personnalisé
//   message.confirmer "Supprimer ?" danger               fenêtre Oui / Non → $reponse vaut oui ou non
//   message.confirmer "Supprimer ?" "$ok"                … et aussi écrit dans $ok
//   message.confirmer "Supprimer ?" alors effacer "Nom" sinon message.info "Annulé"
//   message.demander "Votre nom ?" "$nom"                fenêtre de saisie → $reponse et $nom
//   message.confirmer("Supprimer ?")                     forme avec parenthèses : acceptée aussi

export type MessageKind = "info" | "success" | "warning" | "error" | "confirm" | "ask";
export type MessageNotifyKind = "info" | "success" | "warning" | "error";
export type MessageMode = "modal" | "toast";

/** Types de message : identifiant → noms acceptés après « message. » (français d'abord, anglais ensuite). */
export const MESSAGE_TYPES: Record<string, { kind: MessageKind; modal?: boolean; names: string[]; title: string; summary: string }> = {
  info: { kind: "info", modal: true, names: ["info", "information", "infos"], title: "Information", summary: "Message d'information dans une fenêtre (bandeau avec « bandeau »)." },
  success: { kind: "success", modal: true, names: ["succes", "succès", "reussite", "réussite", "ok", "success"], title: "Succès", summary: "Message de réussite." },
  warning: { kind: "warning", modal: true, names: ["avertir", "avertissement", "attention", "alerte", "warning", "warn"], title: "Avertissement", summary: "Message d'avertissement." },
  error: { kind: "error", modal: true, names: ["erreur", "echec", "échec", "error"], title: "Erreur", summary: "Message d'erreur." },
  modal: { kind: "info", modal: true, names: ["modal", "modale", "dialogue", "dialog", "fenetre", "fenêtre"], title: "Information", summary: "Information affichée dans une fenêtre de dialogue." },
  confirm: { kind: "confirm", modal: true, names: ["confirmer", "confirmation", "confirm", "question"], title: "Confirmation", summary: "Question Oui / Non : $reponse vaut oui ou non." },
  ask: { kind: "ask", modal: true, names: ["demander", "saisir", "saisie", "ask", "prompt"], title: "Saisie", summary: "Demande une saisie : $reponse reçoit le texte (vide si annulé)." },
};
const TYPE_BY_NAME = new Map<string, string>(Object.entries(MESSAGE_TYPES).flatMap(([id, t]) => t.names.map((n) => [n, id] as const)));
export const MESSAGE_TYPE_LIST = "info, succes, avertir, erreur, modal, confirmer, demander";

const MODAL_WORDS = new Set(["modal", "modale", "dialogue", "dialog", "popup", "fenetre", "fenêtre"]);
const TOAST_WORDS = new Set(["toast", "bandeau", "notification"]);
const TITLE_WORDS = new Set(["titre", "title"]);
const BUTTON_WORDS = new Set(["bouton", "boutons", "button", "buttons"]);
const INTO_WORDS = new Set(["dans", "into"]);
const THEN_WORDS = new Set(["alors", "then"]);
const ELSE_WORDS = new Set(["sinon", "else", "autrement"]);
const DANGER_WORDS = new Set(["danger", "dangereux", "destructif"]);
const RESERVED = new Set([...MODAL_WORDS, ...TOAST_WORDS, ...TITLE_WORDS, ...BUTTON_WORDS, ...INTO_WORDS, ...THEN_WORDS, ...ELSE_WORDS, ...DANGER_WORDS]);

export const MESSAGE_USAGE =
  'message[.type] "texte" [modal|bandeau] [titre "Titre"] [boutons "OK" ["Non"]] [danger] ["$cible"] [alors commande … [sinon commande …]]';

/** Retourne l'identifiant du type pour « message.confirmer » (nom en minuscules), ou undefined. */
export function resolveMessageType(commandName: string): string | undefined {
  const m = /^message\.([\p{L}-]+)$/u.exec(commandName.trim().toLocaleLowerCase());
  return m ? TYPE_BY_NAME.get(m[1]) : undefined;
}
/** Vrai pour « message.quelquechose » (type valide ou non) : sert à signaler un type inconnu. */
export const looksLikeTypedMessage = (commandName: string): boolean => /^message\.[\p{L}-]*$/u.test(commandName.trim().toLocaleLowerCase());

/** Forme avec parenthèses : « message.confirmer("Supprimer ?", "$ok") » → « message.confirmer "Supprimer ?" "$ok" ». */
export function normalizeMessageParentheses(line: string): string {
  const m = /^(message\.[\p{L}-]+)\s*\((.*)\)\s*:?$/u.exec(line.trim());
  if (!m) return line;
  let out = ""; let quote = "";
  for (const ch of m[2]) {
    if (quote) { out += ch; if (ch === quote) quote = ""; continue; }
    if (ch === '"' || ch === "'") { quote = ch; out += ch; continue; }
    const c = ch === "," ? " " : ch;
    if (/\s/.test(c) && /\s$/.test(out)) continue; // pas de double espace là où une virgule a été retirée
    out += c;
  }
  return `${m[1]} ${out.trim()}`;
}

export interface MessageBranch { name: string; args: string[]; quoted: boolean[] }
export interface MessageSpec {
  type: string;
  kind: MessageKind;
  /** Texte brut (avant remplacement des {…}) et indication « entre guillemets » (sert à lire une $variable seule). */
  text: string; textQuoted: boolean;
  modal: boolean;
  title?: string;
  okLabel?: string; cancelLabel?: string;
  danger: boolean;
  target?: string;
  yes?: MessageBranch; no?: MessageBranch;
}

export class MessageSyntaxError extends Error {}

function branchOf(tokens: string[], quoted: boolean[], label: string): MessageBranch {
  if (!tokens.length || quoted[0]) throw new MessageSyntaxError(`Après « ${label} », écrivez une commande (ex. ${label} message.info "Fait").`);
  return { name: tokens[0], args: tokens.slice(1), quoted: quoted.slice(1) };
}

/** Analyse les arguments d'une commande « message » typée. Lève MessageSyntaxError (message prêt à afficher). */
export function parseMessageArgs(type: string, args: string[], quoted: boolean[]): MessageSpec {
  const def = MESSAGE_TYPES[type];
  if (!def) throw new MessageSyntaxError(`Type de message inconnu « ${type} » (${MESSAGE_TYPE_LIST}).`);
  const interactive = def.kind === "confirm" || def.kind === "ask";
  const isWord = (i: number, set: Set<string>) => !quoted[i] && set.has(args[i].toLocaleLowerCase());
  // Texte : un seul argument entre guillemets, ou les mots libres qui précèdent le premier mot-clé (comme « message Bonjour à tous »).
  let i = 0; let text = ""; const textQuoted = Boolean(quoted[0]);
  if (args.length && quoted[0]) { text = args[0]; i = 1; }
  else { const words: string[] = []; while (i < args.length && !quoted[i] && !RESERVED.has(args[i].toLocaleLowerCase())) words.push(args[i++]); text = words.join(" "); }
  if (!text.trim() && def.kind !== "info" && def.kind !== "success") throw new MessageSyntaxError(`Texte manquant. Syntaxe : ${MESSAGE_USAGE}`);
  const spec: MessageSpec = { type, kind: def.kind, text, textQuoted, modal: Boolean(def.modal), danger: false };
  for (; i < args.length; i++) {
    if (isWord(i, MODAL_WORDS)) { spec.modal = true; continue; }
    if (isWord(i, TOAST_WORDS)) {
      if (interactive) throw new MessageSyntaxError(`« ${args[i]} » est impossible avec ${type === "confirm" ? "message.confirmer" : "message.demander"} : la réponse se donne dans une fenêtre.`);
      spec.modal = false; continue;
    }
    if (isWord(i, DANGER_WORDS)) { spec.danger = true; continue; }
    if (isWord(i, TITLE_WORDS)) {
      if (i + 1 >= args.length) throw new MessageSyntaxError('« titre » attend un texte : titre "Mon titre".');
      spec.title = args[++i]; continue;
    }
    if (isWord(i, BUTTON_WORDS)) {
      if (i + 1 >= args.length || !quoted[i + 1]) throw new MessageSyntaxError('« boutons » attend un ou deux textes entre guillemets : boutons "Supprimer" "Garder".');
      spec.okLabel = args[++i];
      if (i + 1 < args.length && quoted[i + 1]) spec.cancelLabel = args[++i];
      continue;
    }
    if (isWord(i, INTO_WORDS)) {
      if (!interactive) throw new MessageSyntaxError('« dans » ne s\'utilise qu\'avec message.confirmer et message.demander.');
      if (i + 1 >= args.length) throw new MessageSyntaxError('« dans » attend une cible : dans "$reponse".');
      spec.target = args[++i]; continue;
    }
    if (isWord(i, THEN_WORDS) || isWord(i, ELSE_WORDS)) {
      // « alors A sinon B », « alors A » ou « sinon B » (réponse Non / saisie annulée seulement).
      const startsWithElse = isWord(i, ELSE_WORDS);
      const rest = args.slice(i + 1), restQuoted = quoted.slice(i + 1);
      const elseAt = startsWithElse ? -1 : rest.findIndex((t, k) => !restQuoted[k] && ELSE_WORDS.has(t.toLocaleLowerCase()));
      if ((startsWithElse || elseAt >= 0) && !interactive) throw new MessageSyntaxError("« sinon » n'a de sens qu'avec message.confirmer (Non) ou message.demander (annulé).");
      if (startsWithElse) spec.no = branchOf(rest, restQuoted, "sinon");
      else {
        const yesEnd = elseAt < 0 ? rest.length : elseAt;
        spec.yes = branchOf(rest.slice(0, yesEnd), restQuoted.slice(0, yesEnd), "alors");
        if (elseAt >= 0) spec.no = branchOf(rest.slice(elseAt + 1), restQuoted.slice(elseAt + 1), "sinon");
      }
      return spec;
    }
    if (interactive && !spec.target) { spec.target = args[i]; continue; }
    throw new MessageSyntaxError(`Argument inattendu « ${args[i]} ». Syntaxe : ${MESSAGE_USAGE}`);
  }
  return spec;
}

export const defaultMessageTitle = (type: string): string => MESSAGE_TYPES[type]?.title ?? "Message";

/** Valeurs « oui » / « non » : comparables entre elles quel que soit le mot utilisé (oui, yes, true, vrai / non, no, false, faux). */
const YES = new Set(["oui", "yes", "true", "vrai"]);
const NO = new Set(["non", "no", "false", "faux"]);
export function booleanWord(text: string): boolean | undefined {
  const t = text.trim().toLocaleLowerCase();
  return YES.has(t) ? true : NO.has(t) ? false : undefined;
}
