// golib — moteur de chemins « pathlib » pour BERKIOS CODE (v0.7.296).
// Module pur (sans DOM, sans accès disque) : manipulation LEXICALE de chemins, comme PurePosixPath et
// PureWindowsPath de Python 3.12, plus les fonctions de os.path (normpath, relpath, commonpath, splitext…).
// Les résultats sont comparés à CPython 3.12 dans studio/tests/path-engine.test.ts.

export type PathStyle = "posix" | "windows";

export class PathDomainError extends Error {
  constructor(message: string) { super(message); this.name = "PathDomainError"; }
}

const WIN_RESERVED = new Set([
  "CON", "PRN", "AUX", "NUL", "CONIN$", "CONOUT$",
  ...Array.from({ length: 9 }, (_, i) => `COM${i + 1}`), "COM\u00b9", "COM\u00b2", "COM\u00b3",
  ...Array.from({ length: 9 }, (_, i) => `LPT${i + 1}`), "LPT\u00b9", "LPT\u00b2", "LPT\u00b3",
]);

interface Parsed { drive: string; root: string; tail: string[] }

/** Équivalent de posixpath.splitroot / ntpath.splitroot (Python 3.12). */
function splitRoot(p: string, style: PathStyle): [string, string, string] {
  if (style === "posix") {
    if (p[0] !== "/") return ["", "", p];
    if (p[1] === "/" && p[2] !== "/") return ["", "//", p.slice(2)];
    return ["", "/", p.slice(1)];
  }
  const norm = p.replaceAll("/", "\\");
  if (norm[0] === "\\") {
    if (norm[1] === "\\") {
      const start = norm.slice(0, 8).toUpperCase() === "\\\\?\\UNC\\" ? 8 : 2;
      const i1 = norm.indexOf("\\", start);
      if (i1 === -1) return [p, "", ""];
      const i2 = norm.indexOf("\\", i1 + 1);
      if (i2 === -1) return [p, "", ""];
      return [p.slice(0, i2), p.slice(i2, i2 + 1), p.slice(i2 + 1)];
    }
    return ["", p.slice(0, 1), p.slice(1)];
  }
  if (norm[1] === ":") {
    if (norm[2] === "\\") return [p.slice(0, 2), p.slice(2, 3), p.slice(3)];
    return [p.slice(0, 2), "", p.slice(2)];
  }
  return ["", "", p];
}

/** Équivalent de PurePath._parse_path (Python 3.12). */
function parseOne(path: string, style: PathStyle): Parsed {
  if (path === "") return { drive: "", root: "", tail: [] };
  const sep = style === "windows" ? "\\" : "/";
  if (style === "windows") path = path.replaceAll("/", "\\");
  let [drive, root, rel] = splitRoot(path, style);
  if (!root && drive.startsWith(sep) && !drive.endsWith(sep)) {
    const dp = drive.split(sep);
    if (dp.length === 4 && dp[2] !== "?" && dp[2] !== ".") root = sep;
    else if (dp.length === 6) root = sep;
  }
  return { drive, root, tail: rel.split(sep).filter((x) => x !== "" && x !== ".") };
}

/** os.path.join (posixpath.join / ntpath.join, Python 3.12) sur des textes. */
export function joinText(style: PathStyle, first: string, ...rest: string[]): string {
  if (style === "posix") {
    let path = first;
    for (const b of rest) {
      if (b.startsWith("/")) path = b;
      else if (path === "" || path.endsWith("/")) path += b;
      else path += "/" + b;
    }
    return path;
  }
  const seps = "\\/";
  const isSep = (ch: string | undefined) => ch !== undefined && seps.includes(ch);
  const splitDrive = (p: string): [string, string] => { const [d, r, t] = splitRoot(p, "windows"); return [d, r + t]; };
  let [resultDrive, resultPath] = splitDrive(first);
  for (const p of rest) {
    const [pDrive, pPath] = splitDrive(p);
    if (isSep(pPath[0])) {
      if (pDrive || !resultDrive) resultDrive = pDrive;
      resultPath = pPath;
      continue;
    } else if (pDrive && pDrive !== resultDrive) {
      if (pDrive.toLowerCase() !== resultDrive.toLowerCase()) { resultDrive = pDrive; resultPath = pPath; continue; }
      resultDrive = pDrive;
    }
    if (resultPath && !isSep(resultPath[resultPath.length - 1])) resultPath += "\\";
    resultPath += pPath;
  }
  if (resultPath && !isSep(resultPath[0]) && resultDrive && resultDrive.slice(-1) !== ":") return resultDrive + "\\" + resultPath;
  return resultDrive + resultPath;
}

/** Équivalent de fnmatch.translate pour un élément de chemin (pas de séparateur à l'intérieur). */
function globToRegExp(pat: string, ignoreCase: boolean): RegExp {
  let re = "";
  for (let i = 0; i < pat.length;) {
    const ch = pat[i++];
    if (ch === "*") { while (pat[i] === "*") i++; re += ".*"; }
    else if (ch === "?") re += ".";
    else if (ch === "[") {
      let j = i;
      if (pat[j] === "!") j++;
      if (pat[j] === "]") j++;
      while (j < pat.length && pat[j] !== "]") j++;
      if (j >= pat.length) re += "\\[";
      else {
        let stuff = pat.slice(i, j);
        i = j + 1;
        let neg = false;
        if (stuff[0] === "!") { neg = true; stuff = stuff.slice(1); }
        stuff = stuff.replace(/[\\\]\[^]/g, "\\$&");
        re += stuff === "" ? (neg ? "." : "(?!)") : `[${neg ? "^" : ""}${stuff}]`;
      }
    } else re += ch.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");
  }
  return new RegExp(`^${re}$`, ignoreCase ? "si" : "s");
}

function quoteUtf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let out = "";
  for (const b of bytes) {
    const ch = String.fromCharCode(b);
    out += /[A-Za-z0-9_.\-~/]/.test(ch) ? ch : "%" + b.toString(16).toUpperCase().padStart(2, "0");
  }
  return out;
}

export class PurePath {
  readonly style: PathStyle;
  readonly drive: string;
  readonly root: string;
  readonly tail: readonly string[];

  private constructor(style: PathStyle, drive: string, root: string, tail: readonly string[]) {
    this.style = style; this.drive = drive; this.root = root; this.tail = tail;
  }

  /** PurePosixPath(*segments) / PureWindowsPath(*segments). */
  static of(style: PathStyle, ...segments: string[]): PurePath {
    if (segments.length === 0) return new PurePath(style, "", "", []);
    const p = parseOne(joinText(style, segments[0], ...segments.slice(1)), style);
    return new PurePath(style, p.drive, p.root, p.tail);
  }

  private derive(drive: string, root: string, tail: readonly string[]): PurePath { return new PurePath(this.style, drive, root, tail); }
  private get sep(): string { return this.style === "windows" ? "\\" : "/"; }

  get anchor(): string { return this.drive + this.root; }
  get parts(): string[] { return this.anchor ? [this.anchor, ...this.tail] : [...this.tail]; }
  get name(): string { return this.tail.length ? this.tail[this.tail.length - 1] : ""; }
  get suffix(): string {
    const name = this.name; const i = name.lastIndexOf(".");
    return i > 0 && i < name.length - 1 ? name.slice(i) : "";
  }
  get suffixes(): string[] {
    let name = this.name;
    if (name.endsWith(".")) return [];
    name = name.replace(/^\.+/, "");
    return name.split(".").slice(1).map((s) => "." + s);
  }
  get stem(): string {
    const name = this.name; const i = name.lastIndexOf(".");
    return i > 0 && i < name.length - 1 ? name.slice(0, i) : name;
  }
  get parent(): PurePath {
    if (this.tail.length === 0 && (this.drive || this.root)) return this;
    return this.derive(this.drive, this.root, this.tail.slice(0, -1));
  }
  get parents(): PurePath[] {
    const out: PurePath[] = [];
    for (let n = this.tail.length - 1; n >= 0; n--) out.push(this.derive(this.drive, this.root, this.tail.slice(0, n)));
    return out;
  }

  toString(): string {
    let tail = this.tail;
    if (this.style === "windows" && !this.drive && !this.root && tail.length > 0 && splitRoot(tail[0], "windows")[0] !== "") tail = [".", ...tail];
    const s = this.drive + this.root + tail.join(this.sep);
    return s === "" ? "." : s;
  }
  asPosix(): string { return this.toString().replaceAll("\\", "/"); }

  /** Clé de comparaison : insensible à la casse sous Windows (comme PureWindowsPath). */
  private get key(): string { return this.style === "windows" ? this.toString().toLowerCase() : this.toString(); }
  equals(other: PurePath): boolean { return this.key === other.key; }

  isAbsolute(): boolean {
    if (this.style === "windows") return this.drive !== "" && this.root !== "";
    return this.root !== "";
  }
  isReserved(): boolean {
    if (this.style === "posix" || this.tail.length === 0) return false;
    if (this.drive.startsWith("\\\\")) return false;
    const name = this.tail[this.tail.length - 1].split(".")[0].split(":")[0].replace(/ +$/, "");
    return WIN_RESERVED.has(name.toUpperCase());
  }

  joinpath(...others: string[]): PurePath { return PurePath.of(this.style, this.toString() === "." ? "" : this.toString(), ...others); }

  withName(name: string): PurePath {
    if (!this.name) throw new PathDomainError(`« ${this} » n'a pas de nom.`);
    if (name === "" || name === "." || name.includes("/") || (this.style === "windows" && name.includes("\\"))) throw new PathDomainError(`Nom invalide : « ${name} ».`);
    return this.derive(this.drive, this.root, [...this.tail.slice(0, -1), name]);
  }
  withStem(stem: string): PurePath { return this.withName(stem + this.suffix); }
  withSuffix(suffix: string): PurePath {
    if (suffix.includes("/") || (this.style === "windows" && suffix.includes("\\"))) throw new PathDomainError(`Suffixe invalide : « ${suffix} ».`);
    if ((suffix !== "" && !suffix.startsWith(".")) || suffix === ".") throw new PathDomainError(`Suffixe invalide : « ${suffix} » (il doit commencer par un point).`);
    const name = this.name;
    if (!name) throw new PathDomainError(`« ${this} » n'a pas de nom.`);
    const old = this.suffix;
    return this.derive(this.drive, this.root, [...this.tail.slice(0, -1), old ? name.slice(0, name.length - old.length) + suffix : name + suffix]);
  }

  isRelativeTo(other: PurePath): boolean { return other.equals(this) || this.parents.some((p) => p.equals(other)); }
  relativeTo(other: PurePath, walkUp = false): PurePath {
    const candidates = [other, ...other.parents];
    let step = -1;
    for (let i = 0; i < candidates.length; i++) {
      if (this.isRelativeTo(candidates[i])) { step = i; break; }
      if (!walkUp) throw new PathDomainError(`« ${this} » n'est pas dans le sous-chemin de « ${other} ».`);
      if (candidates[i].name === "..") throw new PathDomainError(`Le segment « .. » de « ${other} » ne peut pas être remonté.`);
    }
    if (step < 0) throw new PathDomainError(`« ${this} » et « ${other} » n'ont pas la même ancre.`);
    const base = candidates[step];
    const parts = [...Array(step).fill(".."), ...this.tail.slice(base.tail.length)];
    return PurePath.of(this.style, ...parts);
  }

  /** PurePath.match (Python 3.12) : motif comparé depuis la droite ; `**` y vaut `*`. */
  match(pattern: string): boolean {
    const pat = PurePath.of(this.style, pattern);
    const patParts = pat.parts;
    if (patParts.length === 0) throw new PathDomainError("Motif vide.");
    const parts = this.parts;
    if (pat.drive || pat.root) { if (patParts.length !== parts.length) return false; }
    else if (patParts.length > parts.length) return false;
    const ci = this.style === "windows";
    for (let i = 1; i <= patParts.length; i++) {
      if (!globToRegExp(patParts[patParts.length - i], ci).test(parts[parts.length - i])) return false;
    }
    return true;
  }

  /** PurePath.full_match (Python 3.13) : tout le chemin, `**` = zéro ou plusieurs éléments. */
  fullMatch(pattern: string): boolean {
    const pat = PurePath.of(this.style, pattern);
    if (pat.parts.length === 0) throw new PathDomainError("Motif vide.");
    const ci = this.style === "windows";
    const a = this.parts, b = pat.parts;
    const go = (i: number, j: number): boolean => {
      if (j === b.length) return i === a.length;
      if (b[j] === "**" && j >= (pat.anchor ? 1 : 0)) {
        for (let k = i; k <= a.length; k++) if (go(k, j + 1)) return true;
        return false;
      }
      if (i === a.length) return false;
      return globToRegExp(b[j], ci).test(a[i]) && go(i + 1, j + 1);
    };
    return go(0, 0);
  }

  isReservedName(): boolean { return this.isReserved(); }

  asUri(): string {
    if (!this.isAbsolute()) throw new PathDomainError("Un chemin relatif ne peut pas devenir une adresse file:// .");
    if (this.style === "posix") return "file://" + quoteUtf8(this.toString());
    if (this.drive.length === 2 && this.drive[1] === ":") return "file:///" + this.drive + quoteUtf8(this.toString().replaceAll("\\", "/").slice(2));
    return "file:" + quoteUtf8(this.toString().replaceAll("\\", "/"));
  }
}

// ───────────────────────────── os.path (calcul lexical) ─────────────────────────────

/** os.path.normpath : réduit « . », « .. » et les séparateurs répétés (sans toucher au disque). */
export function normpath(style: PathStyle, path: string): string {
  if (path === "") return ".";
  const p = style === "windows" ? path.replaceAll("/", "\\") : path;
  const sep = style === "windows" ? "\\" : "/";
  let [drive, root, rest] = splitRoot(p, style);
  if (style === "windows" && drive.startsWith("\\\\") && (drive[2] === "?" || drive[2] === ".")) { return p; }
  const out: string[] = [];
  for (const comp of rest.split(sep)) {
    if (comp === "" || comp === ".") continue;
    if (comp !== ".." || (!root && out.length === 0) || (out.length > 0 && out[out.length - 1] === "..")) out.push(comp);
    else if (out.length > 0) out.pop();
  }
  const result = drive + root + out.join(sep);
  return result === "" ? "." : result;
}

export function splitext(style: PathStyle, p: string): [string, string] {
  const sepIndex = style === "windows" ? Math.max(p.lastIndexOf("\\"), p.lastIndexOf("/")) : p.lastIndexOf("/");
  const dotIndex = p.lastIndexOf(".");
  if (dotIndex > sepIndex) {
    for (let i = sepIndex + 1; i < dotIndex; i++) if (p[i] !== ".") return [p.slice(0, dotIndex), p.slice(dotIndex)];
  }
  return [p, ""];
}

/** os.path.split : (tête, queue) avec la queue = dernier élément (vide si le chemin finit par un séparateur). */
export function splitPath(style: PathStyle, p: string): [string, string] {
  if (style === "posix") {
    const i = p.lastIndexOf("/") + 1;
    let head = p.slice(0, i); const tail = p.slice(i);
    if (head && head !== "/".repeat(head.length)) head = head.replace(/\/+$/, "");
    return [head, tail];
  }
  const [drive, root, rest] = splitRoot(p, "windows");
  let i = rest.length;
  while (i > 0 && rest[i - 1] !== "\\" && rest[i - 1] !== "/") i--;
  return [drive + root + rest.slice(0, i).replace(/[\\/]+$/, ""), rest.slice(i)];
}

export function abspath(style: PathStyle, path: string, cwd: string): string {
  const full = style === "posix" ? (path.startsWith("/") ? path : joinText("posix", cwd, path)) : joinText("windows", cwd, path);
  return normpath(style, full);
}

export function relpath(style: PathStyle, path: string, start: string, cwd: string): string {
  if (path === "") throw new PathDomainError("Chemin vide.");
  const norm = (s: string) => style === "windows" ? s.toLowerCase() : s;
  const a = PurePath.of(style, abspath(style, path, cwd)), b = PurePath.of(style, abspath(style, start, cwd));
  if (norm(a.drive + a.root) !== norm(b.drive + b.root)) {
    if (norm(a.drive) !== norm(b.drive)) throw new PathDomainError(`Chemins sur des lecteurs différents : « ${a.drive} » et « ${b.drive} ».`);
  }
  let i = 0;
  while (i < a.tail.length && i < b.tail.length && norm(a.tail[i]) === norm(b.tail[i])) i++;
  const rel = [...Array(b.tail.length - i).fill(".."), ...a.tail.slice(i)];
  return rel.length ? rel.join(style === "windows" ? "\\" : "/") : ".";
}

export function commonpath(style: PathStyle, paths: string[]): string {
  if (paths.length === 0) throw new PathDomainError("commonpath() : liste de chemins vide.");
  const parsed = paths.map((p) => PurePath.of(style, p));
  if (new Set(parsed.map((p) => p.root !== "")).size > 1) throw new PathDomainError("Impossible de mélanger chemins absolus et relatifs.");
  const low = (s: string) => style === "windows" ? s.toLowerCase() : s;
  if (new Set(parsed.map((p) => low(p.drive))).size > 1) throw new PathDomainError("Les chemins n'ont pas le même lecteur.");
  const first = parsed[0];
  let n = first.tail.length;
  for (const p of parsed.slice(1)) {
    let k = 0;
    while (k < n && k < p.tail.length && low(p.tail[k]) === low(first.tail[k])) k++;
    n = k;
  }
  const out = first.drive + first.root + first.tail.slice(0, n).join(style === "windows" ? "\\" : "/");
  return out;
}

/** Style d'un texte quand le réglage est « auto » : Windows si lecteur, UNC ou antislash sans barre oblique. */
export function detectStyle(text: string): PathStyle {
  if (/^[A-Za-z]:/.test(text) || text.startsWith("\\\\")) return "windows";
  if (text.includes("\\") && !text.includes("/")) return "windows";
  return "posix";
}

// ───────────────────────────── état global (style et répertoire courant) ─────────────────────────────

export interface PathSettings { style: "auto" | PathStyle; cwd: string }
export const globalPaths: PathSettings = { style: "auto", cwd: "/" };
export function resetPathSettings(): void { globalPaths.style = "auto"; globalPaths.cwd = "/"; }
export function resolveStyle(...texts: string[]): PathStyle {
  if (globalPaths.style !== "auto") return globalPaths.style;
  return texts.some((t) => detectStyle(t) === "windows") ? "windows" : "posix";
}
