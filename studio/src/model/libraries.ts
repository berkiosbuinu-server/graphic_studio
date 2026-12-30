// Validation des bibliothèques BERKIOS CODE (fichiers .bkl). Module pur : utilisé par le Studio, jamais d'exécution.
import { parseComponentScript, resolveScriptCommand } from "./component-script.ts";
import { LIBRARY_FORMAT, type LibraryCommand, type LibraryDef } from "./library-registry.ts";

export const LIBRARY_LIMITS = { commands: 200, bodyLines: 40, lineChars: 300, names: 8, maxArgs: 9 } as const;
export const LIBRARY_PERMISSIONS = ["reseau", "fichiers", "presse-papiers", "impression", "audio", "video", "stockage"] as const;

/** Capacité de l'hôte requise par chaque commande intégrée. */
const COMMAND_PERMISSION: Record<string, string> = {
  request: "reseau", "rest-call": "reseau", "rest-base": "reseau", download: "fichiers", clipboardcopy: "presse-papiers", print: "impression",
  audio: "audio", video: "video", pdf: "impression", store: "stockage", recall: "stockage", forget: "stockage", "virtual-delete-folder": "stockage",
};

const ID_RE = /^[a-z][a-z0-9_-]{1,39}$/;
const NAME_RE = /^[\p{L}][\p{L}\p{N}_-]{0,39}$/u;
const SEMVER_RE = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const HEADER_LINE_RE = /^(?:on|when|quand|lorsque|toutes\s+les|chaque|every)\b/iu;

export interface LibraryCheck { ok: boolean; errors: string[]; library?: LibraryDef }

/** Permissions nécessaires aux lignes données (commandes intégrées repérées dans chaque ligne, imbriquées comprises). */
export function inferPermissions(lines: readonly string[]): string[] {
  const found = new Set<string>();
  for (const line of lines) {
    for (const word of line.split(/\s+/)) {
      const id = resolveScriptCommand(word.replace(/:$/, "").toLocaleLowerCase());
      if (id && COMMAND_PERMISSION[id]) found.add(COMMAND_PERMISSION[id]);
    }
  }
  return [...found];
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Vérifie et normalise une bibliothèque (donnée JSON inconnue). N'accepte que des macros fondées sur les commandes intégrées. */
export function validateLibrary(raw: unknown): LibraryCheck {
  const errors: string[] = [];
  const o = raw as Record<string, unknown> | null;
  if (!o || typeof o !== "object" || Array.isArray(o)) return { ok: false, errors: ["La bibliothèque doit être un objet JSON."] };
  if (o.format !== LIBRARY_FORMAT) errors.push(`format attendu : « ${LIBRARY_FORMAT} ».`);
  const id = str(o.id, 40);
  if (!ID_RE.test(id)) errors.push("id invalide (lettres minuscules, chiffres, - et _ ; 2 à 40 caractères).");
  const version = str(o.version, 20);
  if (!SEMVER_RE.test(version)) errors.push("version invalide (forme 1.2.3).");
  const title = str(o.title, 80);
  if (!title) errors.push("titre manquant.");
  const permissions = Array.isArray(o.permissions) ? o.permissions.map((p) => String(p)) : [];
  for (const p of permissions) if (!(LIBRARY_PERMISSIONS as readonly string[]).includes(p)) errors.push(`permission inconnue : « ${p} ».`);
  const rawCommands = Array.isArray(o.commands) ? o.commands : [];
  if (!rawCommands.length) errors.push("la bibliothèque doit définir au moins une commande.");
  if (rawCommands.length > LIBRARY_LIMITS.commands) errors.push(`trop de commandes (${LIBRARY_LIMITS.commands} maximum).`);
  const commands: LibraryCommand[] = [];
  const seenIds = new Set<string>(), seenNames = new Set<string>();
  rawCommands.slice(0, LIBRARY_LIMITS.commands).forEach((entry, index) => {
    const c = entry as Record<string, unknown>;
    const where = `commande ${index + 1}${typeof c?.id === "string" ? ` « ${c.id} »` : ""}`;
    if (!c || typeof c !== "object") { errors.push(`${where} : objet attendu.`); return; }
    const cid = str(c.id, 40);
    if (!ID_RE.test(cid)) errors.push(`${where} : id invalide.`);
    if (seenIds.has(cid)) errors.push(`${where} : id en double.`);
    seenIds.add(cid);
    const names = (Array.isArray(c.names) ? c.names : []).map((n) => String(n).toLocaleLowerCase()).slice(0, LIBRARY_LIMITS.names);
    if (!names.length) errors.push(`${where} : au moins un nom est requis.`);
    for (const n of names) {
      if (!NAME_RE.test(n)) errors.push(`${where} : nom invalide « ${n} ».`);
      if (seenNames.has(n)) errors.push(`${where} : nom « ${n} » déjà défini dans la bibliothèque.`);
      seenNames.add(n);
    }
    const minArgs = Number.isInteger(c.minArgs) ? Number(c.minArgs) : 0;
    const maxArgs = c.maxArgs === undefined ? undefined : Number(c.maxArgs);
    if (minArgs < 0 || minArgs > LIBRARY_LIMITS.maxArgs || (maxArgs !== undefined && (!Number.isInteger(maxArgs) || maxArgs < minArgs || maxArgs > LIBRARY_LIMITS.maxArgs))) errors.push(`${where} : minArgs/maxArgs invalides (0 à ${LIBRARY_LIMITS.maxArgs}).`);
    const body = Array.isArray(c.body) ? c.body.map((l) => String(l)) : [];
    if (!body.length || body.length > LIBRARY_LIMITS.bodyLines) errors.push(`${where} : le corps doit contenir 1 à ${LIBRARY_LIMITS.bodyLines} lignes.`);
    for (const line of body) if (line.length > LIBRARY_LIMITS.lineChars) errors.push(`${where} : ligne trop longue.`);
    const code = body.filter((l) => l.trim() && !l.trim().startsWith("#") && !l.trim().startsWith("//"));
    if (code.some((l) => HEADER_LINE_RE.test(l.trim()))) errors.push(`${where} : « quand », « toutes les » et « touche » sont interdits dans un corps de commande.`);
    for (const m of body.join("\n").matchAll(/%(\d)/g)) if (Number(m[1]) < 1 || Number(m[1]) > (maxArgs ?? LIBRARY_LIMITS.maxArgs)) errors.push(`${where} : %${m[1]} dépasse maxArgs.`);
    // Analyse du corps avec des arguments factices : toute commande inconnue ou toute syntaxe invalide est refusée.
    const sample = code.map((l) => l.replace(/%\*/g, '"x" "x"').replace(/%\d/g, '"x"')).join("\n");
    if (code.length) {
      const parsed = parseComponentScript(sample);
      for (const d of parsed.diagnostics) errors.push(`${where} : ${d.message}`);
    }
    const needed = inferPermissions(code);
    for (const p of needed) if (!permissions.includes(p)) errors.push(`${where} : permission « ${p} » requise mais non déclarée.`);
    commands.push({ id: cid, names, usage: str(c.usage, 200) || `${names[0]} …`, summary: str(c.summary, 200), minArgs, ...(maxArgs !== undefined ? { maxArgs } : {}), body });
  });
  if (errors.length) return { ok: false, errors };
  return {
    ok: true, errors: [],
    library: { format: LIBRARY_FORMAT, id, version, title, description: str(o.description, 400) || undefined, author: str(o.author, 80) || undefined, license: str(o.license, 40) || undefined, permissions: [...new Set(permissions)], commands },
  };
}

/** Garde les bibliothèques valides d'une liste inconnue (ouverture d'un projet) ; une seule version par id. */
export function sanitizeLibraries(raw: unknown): LibraryDef[] {
  if (!Array.isArray(raw)) return [];
  const out = new Map<string, LibraryDef>();
  for (const item of raw) { const check = validateLibrary(item); if (check.ok && check.library) out.set(check.library.id, check.library); }
  return [...out.values()];
}
