/** Langage de programmation d'un projet : BERKIOS, Python, ou les deux mélangés (défaut). */
export type Programming = "both" | "berkios" | "python";
export const PROGRAMMING_CHOICES: [Programming, string][] = [["both", "BERKIOS et Python"], ["berkios", "BERKIOS uniquement"], ["python", "Python uniquement"]];
export const isProgramming = (v: unknown): v is Programming => v === "both" || v === "berkios" || v === "python";

let current: Programming = "both";
export const setProgramming = (v?: Programming) => { current = v || "both"; };
export const programming = () => current;

const EVENTS: Record<string, string> = { click: "clic", change: "changement", submit: "soumettre", load: "chargement", focus: "focus", blur: "blur", close: "fermeture" };

/** Mode « Python uniquement » : « def on_click(): » devient un événement exécuté par le moteur existant. */
export function pythonToScript(source: string): { source: string; errors: { line: number; message: string }[] } {
  const errors: { line: number; message: string }[] = [];
  if (!source.trim()) return { source, errors };
  const shared: string[] = [];
  const handlers: { event: string; body: string[] }[] = [];
  let body: string[] | null = null;
  source.replace(/\r/g, "").split("\n").forEach((line, i) => {
    const def = /^def\s+on_([a-z]+)\s*\(\s*\)\s*:\s*(?:#.*)?$/.exec(line);
    if (def && EVENTS[def[1]]) { body = []; handlers.push({ event: EVENTS[def[1]], body }); return; }
    if (/^\s*(quand|lorsque|when|on)\s+\p{L}/u.test(line)) errors.push({ line: i + 1, message: "Projet Python : remplacez « quand … : » par une fonction, par exemple « def on_click(): »." });
    if (body && (/^\s/.test(line) || !line.trim())) body.push(line);
    else { body = null; shared.push(line); }
  });
  if (!handlers.length) errors.push({ line: 1, message: "Aucun événement : ajoutez « def on_click(): » (ou on_change, on_load…)." });
  const out: string[] = [];
  for (const h of handlers) {
    const indent = Math.min(...h.body.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length), 99);
    out.push(`quand ${h.event}:`, "    python:");
    for (const l of [...shared, ...h.body.map((l) => l.slice(indent))]) if (l.trim()) out.push("        " + l);
  }
  return { source: out.join("\n"), errors };
}

/** Vrai si pyCode/main.py attache un gestionnaire « @app.on("click", "bouton") » à ce composant. */
export function hasPyHandler(code: string | undefined, event: string, name: string): boolean {
  if (!code) return false;
  const safe = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^@app\\.on\\(\\s*["']${event}["']\\s*,\\s*["']${safe}["']\\s*\\)`, "m").test(code);
}

/** Script exécuté par le moteur : objet « app » (même API que la bibliothèque pip), main.py, puis l'événement. */
export function pyCodeScript(code: string, event: string, name: string, values: Record<string, string>, mode: Programming): string {
  const python = [
    "import json as _json",
    `_values = _json.loads(${JSON.stringify(JSON.stringify(values))})`,
    "class _Component:",
    "    def __init__(self, name): self.__dict__['name'] = name",
    "    @property",
    "    def text(self): return _values.get(self.name, '')",
    "    @text.setter",
    "    def text(self, value):",
    "        _values[self.name] = str(value)",
    "        berkios_set(self.name, str(value))",
    "class _App:",
    "    def __init__(self): self.handlers = {}",
    "    names = property(lambda self: list(_values))",
    "    def __getitem__(self, name):",
    "        if name not in _values: raise KeyError('Composant introuvable : ' + name)",
    "        return _Component(name)",
    "    def on(self, event, name):",
    "        def register(function):",
    "            self.handlers.setdefault((event, name), []).append(function)",
    "            return function",
    "        return register",
    "app = _App()",
    "def berkios_open(name): berkios_set('__berkios_open__', str(name))",
    ...code.replace(/\r/g, "").split("\n"),
    `for _handler in app.handlers.get((${JSON.stringify(event)}, ${JSON.stringify(name)}), []):`,
    `    _handler(app[${JSON.stringify(name)}])`,
  ].filter((line) => line.trim());
  const header = mode === "python" ? [`def on_${event}():`] : [`quand ${EVENTS[event]}:`, "    python:"];
  const indent = mode === "python" ? "    " : "        ";
  return [...header, ...python.map((line) => indent + line)].join("\n");
}

/** Découpe pyCode/main.py en blocs de premier niveau (les décorateurs restent avec leur fonction). */
function pyBlocks(code: string): string[] {
  const blocks: string[][] = [];
  for (const line of code.replace(/\r/g, "").split("\n")) {
    const current = blocks.at(-1);
    const starts = /^[^\s#)\]}]/.test(line);
    const decorated = current && current.filter((l) => l.trim() && !l.startsWith("#")).every((l) => l.startsWith("@"));
    if (!current || (starts && !(decorated && current.some((l) => l.startsWith("@"))))) blocks.push([line]);
    else current.push(line);
  }
  return blocks.map((b) => b.join("\n"));
}

const attachedTo = (block: string, name: string) => {
  const safe = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^@app\\.on\\(\\s*["'][a-z]+["']\\s*,\\s*["']${safe}["']\\s*\\)`, "m").test(block);
};

/** Gestionnaires « @app.on » d'un composant, tels qu'affichés dans son éditeur de code. */
export function componentPython(code: string, name: string): string {
  return pyBlocks(code).filter((b) => attachedTo(b, name)).map((b) => b.trimEnd()).join("\n\n\n");
}

/** Remplace les gestionnaires du composant par le texte édité, sans toucher au reste du fichier. */
export function replaceComponentPython(code: string, name: string, edited: string): string {
  const out: string[] = [];
  let placed = false;
  for (const block of pyBlocks(code)) {
    if (!attachedTo(block, name)) out.push(block.trimEnd());
    else if (!placed) { out.push(edited.trimEnd()); placed = true; }
  }
  if (!placed) out.push(edited.trimEnd());
  const text = out.filter((b) => b.trim()).join("\n\n\n");
  return text ? text + "\n" : "";
}
