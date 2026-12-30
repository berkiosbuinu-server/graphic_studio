// Lignes de commande : découpage / assemblage des arguments et description d'une application « commande » (IR du compilateur).

/** Découpe une ligne de commande façon shell simplifié : espaces, guillemets "..." ou '...', \" dans les guillemets doubles. */
export function splitCommandLine(line) {
  const out = [];
  let cur = "", has = false, quote = null;
  const s = String(line ?? "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === quote) { quote = null; continue; }
      if (c === "\\" && quote === '"' && (s[i + 1] === '"' || s[i + 1] === "\\")) { cur += s[++i]; continue; }
      cur += c; continue;
    }
    if (c === '"' || c === "'") { quote = c; has = true; continue; }
    if (/\s/.test(c)) { if (has || cur) { out.push(cur); cur = ""; has = false; } continue; }
    cur += c; has = true;
  }
  if (quote) { const e = new Error("Guillemet non fermé dans la ligne de commande."); e.code = "E_UNCLOSED_QUOTE"; throw e; }
  if (has || cur) out.push(cur);
  return out;
}

/** Inverse de splitCommandLine (guillemets seulement si nécessaire). */
export function joinCommandLine(argv) {
  return argv.map((a) => (a === "" || /[\s"']/.test(a) ? `"${a.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"` : a)).join(" ");
}

/** Description lisible d'une application « commande » : commandes, arguments, options (utilisée par le panneau d'arguments et la complétion). */
export function describeCli(ir) {
  if (!ir || ir.kind !== "cli") return null;
  return {
    id: ir.id, name: ir.name, version: ir.version, description: ir.description || "",
    single: ir.commands.length === 1,
    commands: ir.commands.map((c) => ({
      id: c.id, name: c.name, description: c.description || "",
      arguments: c.params.filter((p) => p.kind === "argument").map(paramInfo),
      options: c.params.filter((p) => p.kind === "option").map(paramInfo),
    })),
  };
}
/** Minuscules sans accents : `--répétitions` et `--repetitions` désignent la même option. */
const plain = (t) => String(t).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const paramInfo = (p) => ({ id: p.id, name: p.name, flag: p.flag, type: p.type, required: !!p.required, default: p.default });

/** Propositions de complétion pour la ligne de commande en cours (`line` = texte saisi, `desc` = describeCli). */
export function completeCommandLine(desc, line) {
  if (!desc) return [];
  const endsWithSpace = /\s$/.test(line);
  let words;
  try { words = splitCommandLine(line); } catch { return []; }
  const current = endsWithSpace ? "" : words.pop() ?? "";
  const hasCommand = !desc.single && words.length > 0 && desc.commands.some((c) => c.id === words[0] || c.name === words[0]);
  const out = [];
  if (!desc.single && !hasCommand && words.length === 0) {
    for (const c of desc.commands) if (c.id.startsWith(current)) out.push({ text: c.id, detail: c.description, kind: "commande" });
  }
  const cmd = desc.single ? desc.commands[0] : desc.commands.find((c) => c.id === words[0] || c.name === words[0]);
  if (cmd && (current.startsWith("-") || current === "")) {
    const used = new Set(words.filter((w) => w.startsWith("--")).map((w) => plain(w.slice(2).split("=")[0])));
    for (const o of cmd.options) if (!used.has(plain(o.flag)) && !used.has(plain(o.name)) && (`--${o.flag}`.startsWith(current) || `--${plain(o.name)}`.startsWith(plain(current)))) out.push({ text: `--${o.flag}`, detail: `${o.type}${o.type === "boolean" ? "" : ` (défaut : ${o.default})`}`, kind: "option" });
    if ("--help".startsWith(current) && current.startsWith("-")) out.push({ text: "--help", detail: "aide générée", kind: "option" });
  }
  return out;
}
