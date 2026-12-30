// Génère libraries-repo/libraries/numlib.bkl et libraries-repo/docs/numlib.md à partir de la table de commandes numLib
// (studio/src/model/numlib-commands.ts). Usage : node --experimental-strip-types scripts/build-numlib.mjs
// Règle de noms : un nom NumPy déjà pris par une commande intégrée (sum, min, abs, round…) reste utilisable en forme qualifiée
// (numlib.sum) et reçoit l'alias sans conflit np_<nom> ; un nom français en conflit reçoit le suffixe -np.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NUMLIB_ENTRIES } from "../studio/src/model/numlib-commands.ts";
import { resolveScriptCommand } from "../studio/src/model/component-script.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const libDir = path.join(root, "libraries-repo", "libraries");
const taken = new Set();
for (const f of readdirSync(libDir).filter((x) => x.endsWith(".bkl") && x !== "numlib.bkl"))
  for (const c of JSON.parse(readFileSync(path.join(libDir, f), "utf8")).commands) for (const n of c.names) taken.add(n);

const builtin = (n) => resolveScriptCommand(n) !== undefined;
const clash = (n) => builtin(n) || taken.has(n);
const commands = [], qualifiedOnly = [];
const used = new Set();
for (const e of NUMLIB_ENTRIES) {
  const names = [];
  const push = (n) => { if (!used.has(n)) { used.add(n); names.push(n); } };
  if (clash(e.py)) { qualifiedOnly.push(e.py); push(e.py); push(`np_${e.py}`); } else push(e.py);   // e.py reste en tête : forme qualifiée numlib.<nom>
  for (const f of e.fr) push(clash(f) ? `${f}-np` : f);
  commands.push({ id: e.py.replaceAll("_", "-"), names, usage: `${e.py} ${e.args}`, summary: e.summary, minArgs: e.min, maxArgs: Math.min(9, e.max + (e.opts?.length ?? 0)), body: [`${e.id} %*`] });
}
const lib = {
  format: "berkios-library/1", id: "numlib", version: "1.0.0", title: "numLib",
  description: `Équivalent de NumPy : tableaux numériques N-D (vecteurs, matrices, tenseurs), diffusion, axes, tranches, statistiques, tri, ensembles, algèbre linéaire (det, inv, solve, qr, svd, eigh…), polynômes, interpolation. ${commands.length} commandes sous leur nom NumPy et en français.`,
  author: "BERKIOS", license: "MIT", permissions: [], commands,
};
writeFileSync(path.join(libDir, "numlib.bkl"), `${JSON.stringify(lib, null, 2)}\n`, "utf8");

// ── documentation ──
const groups = [...new Set(NUMLIB_ENTRIES.map((e) => e.group))];
const esc = (t) => t.replaceAll("|", "\\|");
const L = [];
L.push("# numLib — NumPy pour BERKIOS CODE", "", `Bibliothèque \`numlib\` 1.0.0 — ${commands.length} commandes, aucune permission. Les mêmes commandes existent comme commandes intégrées \`np-<nom>\` (catégorie « Tableaux numériques » du Studio), sans installation.`, "");
L.push("## En deux minutes", "", "```text", "quand clic", "  # vecteurs et matrices s'écrivent comme à la main", '  set "$A" "1, 2; 3, 4"', '  inv "$Ai" "$A"                      # inverse', '  solve "$x" "$A" "5, 6"               # résout A·x = b', '  np_sum "$s" "$A" axis=0              # somme de chaque colonne (sum est déjà pris : np_sum)', '  slice "$p" "$A" ":, 0"               # première colonne, comme A[:, 0]', '  linspace "$t" 0 1 5                  # 0, 0.25, 0.5, 0.75, 1', '  polyfit "$c" "1,2,3,4" "2,4.1,5.9,8.2" 1', "```", "");
L.push("## Format des tableaux", "", "- **Texte** (jusqu'à 2 dimensions) : vecteur `1, 2, 3` ; matrice `1, 2; 3, 4` ; une seule ligne `1, 2, 3;` ; scalaire `5`. Identique aux commandes « Matrices & vecteurs ».", "- **Crochets** (toutes dimensions, comme NumPy) : `[[1, 2], [3, 4]]`, `[[[1, 2]], [[3, 4]]]`, `[]`. Au-delà de 2 dimensions, la sortie est toujours en crochets.", "- Le résultat reprend le style du **premier tableau** donné à la commande.", "- Valeurs : décimaux avec le **point**, `nan`, `inf`, `-inf`, `true`/`false` (lus comme 1/0). Sorties à 12 chiffres significatifs.", "- Les comparaisons (`equal`, `greater`, `isnan`…) donnent des tableaux de 1/0 ; `any`, `all`, `allclose`, `array_equal` donnent `true`/`false`.", "- Limites : 100 000 valeurs et 8 dimensions par tableau.", "");
L.push("## Conventions", "", "- **Indices et axes comme NumPy** : à partir de **0**, les négatifs comptent depuis la fin (`-1` = dernier). (Les commandes « Matrices & vecteurs » comptent à partir de 1.)", "- **Options nommées** : `axis=0` (ou `axe=0`), `ddof=1`, `decimals=2`, `side=right`, `mode=same`, `k=1`… ; `axis=none` = tout le tableau. Une option peut valoir une variable : `axis=$n`.", "- **Diffusion (broadcasting)** : `add \"$r\" \"[[1],[2]]\" \"[10, 20]\"` donne `[[11, 21], [12, 22]]`, règles de NumPy.", "- **Tranches** : `slice \"$r\" \"$a\" \"1:3, ::2\"`, `\"..., 0\"`, `\"-1\"`, `\"::-1\"`, `newaxis` ; `setitem` écrit dans une zone : `setitem \"$a\" \"0, 1:3\" 9`.", "- **Plusieurs sorties** : `qr \"$Q\" \"$R\" \"$A\"`, `svd \"$U\" \"$S\" \"$Vt\" \"$A\"`, `eigh \"$w\" \"$V\" \"$A\"`, `unique_counts \"$v\" \"$n\" \"$a\"`, `histogram \"$n\" \"$bornes\" \"$a\" 5`.", "- **Aléatoire** : `rand`, `randn`, `random_randint`, `random_choice`, `permutation` utilisent le générateur à graine de Randomy (`graine-aleatoire 42`) : reproductible, mais **pas les mêmes tirages que NumPy**.", "");
if (qualifiedOnly.length) L.push("## Noms déjà pris par une commande intégrée", "", `Ces noms NumPy existent déjà dans BERKIOS CODE ou dans une autre bibliothèque : écrivez la forme qualifiée \`numlib.<nom>\` ou l'alias \`np_<nom>\` (ou la commande intégrée \`np-<nom>\`).`, "", qualifiedOnly.map((n) => `\`${n}\``).join(", "), "");
for (const g of groups) {
  const list = NUMLIB_ENTRIES.filter((e) => e.group === g);
  L.push(`## ${g} (${list.length})`, "", "| Syntaxe | Noms | Rôle |", "|---|---|---|");
  for (const e of list) { const c = commands.find((x) => x.id === e.py.replaceAll("_", "-")); L.push(`| \`${esc(c.usage)}\` | ${[...c.names.slice(1), e.id].map((n) => `\`${n}\``).join(", ")} | ${esc(e.summary)} |`); }
  L.push("");
}
L.push("## Limites", "", "- Réels en double précision uniquement : pas de complexes, d'entiers de taille fixe, de dtype ni de tableaux structurés.", "- Algèbre linéaire sur matrices **2D** (pas de lots empilés, sauf `matmul` et `dot`) ; `eigh` = matrices symétriques (valeurs propres générales/complexes non fournies) ; `svd` en mode réduit ; le signe des vecteurs propres/singuliers est arbitraire, comme dans NumPy.", "- `argsort` est toujours stable ; `histogram` ne fournit que les effectifs et les bornes ; `cov`/`corrcoef` : une variable par ligne.", "- Les commandes fonctionnent dans l'aperçu du Studio ; le port Dart de l'application Flutter n'est pas fait (voir RELEASE_NOTES_numlib.md).", "");
writeFileSync(path.join(root, "libraries-repo", "docs", "numlib.md"), L.join("\n"), "utf8");
console.log(`✓ numlib.bkl : ${commands.length} commandes ; ${qualifiedOnly.length} noms NumPy déjà pris (alias np_<nom>)`);
