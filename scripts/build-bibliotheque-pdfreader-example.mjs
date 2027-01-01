// Génère examples/Library/pdfreader/03-liseuse-pdf.berkios.json et 04-fiche-lecture-pdf.berkios.json
// Usage : node scripts/build-bibliotheque-pdfreader-example.mjs   (depuis la racine du projet)
// Les deux exemples embarquent la bibliothèque « pdfreader » (l'exemple 04 ajoute « datetime » et « systeme ») : ils s'ouvrent sans rien installer.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = JSON.parse(readFileSync(path.join(root, "examples/berkios-code/1.3/code-composants/05-calculateur-facture.berkios.json"), "utf8"));
const lib = (id) => JSON.parse(readFileSync(path.join(root, `libraries-repo/libraries/${id}.bkl`), "utf8"));
const [labelTpl, inputTpl, , , buttonTpl] = base.interfaces[0].widgets;
const SAMPLE = "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf";

const make = (tpl, id, text, x, y, width, height, extra = {}) => ({ ...structuredClone(tpl), id, name: id, text, x, y, width, height, ...extra });
const kit = (header) => ({
  label: (id, text, x, y, w, h, extra) => make(labelTpl, id, text, x, y, w, h, extra),
  input: (id, text, x, y, w, kind = "text") => make(inputTpl, id, text, x, y, w, 42, { inputKind: kind }),
  button: (id, text, x, y, w, source) => make(buttonTpl, id, text, x, y, w, 46, { script: { language: "fr", target: id, source: header + source } }),
  onLoad: (id, text, x, y, w, h, source) => make(labelTpl, id, text, x, y, w, h, { script: { language: "fr", target: id, source: header + source } }),
});
const lines = (...l) => l.join("\n");

function write(file, name, description, canvas, interfaceName, widgets, libraries) {
  const project = {
    ...base, name, description, author: "BERKIOS GRAPHIC — Formation", appVersion: "1.0.0", canvas,
    interfaces: [{ ...base.interfaces[0], name: interfaceName, canvas, widgets }],
    widgets, libraries, createdAt: "2026-10-24T00:00:00.000Z", updatedAt: "2026-10-24T00:00:00.000Z",
  };
  const out = path.join(root, "examples/Library/pdfreader", file);
  writeFileSync(out, JSON.stringify(project, null, 2) + "\n");
  console.log("✓", path.relative(root, out), `(${widgets.length} composants, bibliothèques ${libraries.map((l) => `${l.id}@${l.version}`).join(", ")})`);
}

// ───────────── 03 — Liseuse PDF : pages, progression, signets, reprise ─────────────
{
  const k = kit("# BERKIOS CODE — script du composant (bibliothèque : pdfreader)\n");
  const refresh = ['  pdf-page-sur "page" "total" "repere"', '  pdf-progression "page" "total" "progression"', '  pdf-pages-restantes "page" "total" "restantes"'];
  const widgets = [
    k.onLoad("titre", "Liseuse PDF", 24, 20, 700, 46, lines("quand chargement", '  set "total" "12"', '  set "zoom" "100"', '  pdf-reprendre "liseuse-pdf" "page"', ...refresh)),
    k.input("document", "Document (adresse .pdf ou nom)", 24, 90, 560),
    k.input("estpdf", "Est-ce un PDF ?", 600, 90, 276),
    k.button("verifier", "Vérifier le nom", 24, 150, 200, lines("quand clic", '  obligatoire "document"', '  pdf-est-pdf "document" "estpdf"')),
    k.button("ouvrir", "Ouvrir l'exemple PDF", 240, 150, 220, lines("quand clic", `  pdf-ouvrir-lien "${SAMPLE}"`)),
    k.input("page", "Page", 24, 220, 160, "number"),
    k.input("total", "Nombre de pages", 200, 220, 200, "number"),
    k.input("repere", "Repère", 416, 220, 200),
    k.input("progression", "Progression (%)", 632, 220, 244),
    k.button("precedente", "◀ Précédente", 24, 290, 160, lines("quand clic", '  pdf-page-precedente "page"', ...refresh)),
    k.button("suivante", "Suivante ▶", 200, 290, 160, lines("quand clic", '  pdf-page-suivante "page" "total"', ...refresh)),
    k.button("premiere", "⏮ Première", 376, 290, 160, lines("quand clic", '  pdf-premiere-page "page"', ...refresh)),
    k.button("derniere", "Dernière ⏭", 552, 290, 160, lines("quand clic", '  pdf-derniere-page "page" "total"', ...refresh)),
    k.input("aller", "Aller à la page…", 24, 360, 200, "number"),
    k.button("allerbtn", "Aller", 240, 360, 120, lines("quand clic", '  obligatoire "aller"', '  pdf-aller-page "page" "total" "aller"', ...refresh)),
    k.input("restantes", "Pages restantes", 376, 360, 200),
    k.input("zoom", "Zoom (%)", 592, 360, 140, "number"),
    k.button("zplus", "＋", 740, 360, 60, lines("quand clic", '  pdf-zoom-avant "zoom"')),
    k.button("zmoins", "－", 816, 360, 60, lines("quand clic", '  pdf-zoom-arriere "zoom"')),
    k.input("signets", "Signets (pages)", 24, 430, 560),
    k.input("nbsignets", "Nombre de signets", 600, 430, 276),
    k.button("signetplus", "★ Signet sur cette page", 24, 500, 240, lines("quand clic", '  obligatoire "page"', '  pdf-signet-ajouter "signets" "page"', '  pdf-signets-nombre "signets" "nbsignets"')),
    k.button("signetmoins", "Retirer ce signet", 280, 500, 200, lines("quand clic", '  pdf-signet-retirer "signets" "page"', '  pdf-signets-nombre "signets" "nbsignets"')),
    k.button("memoriser", "Mémoriser ma page", 496, 500, 200, lines("quand clic", '  obligatoire "page"', '  pdf-memoriser "liseuse-pdf" "page"', '  message "Page mémorisée."')),
    k.button("reprendre", "Reprendre", 712, 500, 164, lines("quand clic", '  pdf-reprendre "liseuse-pdf" "page"', ...refresh)),
    k.label("aide", "Exemple de la bibliothèque « pdfreader » : elle gère l'état de lecture (page, progression, signets, reprise, zoom) à partir de champs. BERKIOS CODE ne sait pas encore lire le contenu d'un PDF : le nombre de pages se saisit à la main, et « Ouvrir l'exemple PDF » ouvre le fichier dans le navigateur (adresse écrite dans le script). « Mémoriser » conserve la page pour la prochaine ouverture de l'application générée.", 24, 570, 852, 100),
  ];
  write("03-liseuse-pdf.berkios.json", "Liseuse PDF (bibliothèque pdfreader)",
    "Navigation de page en page, progression, signets, zoom et reprise de lecture — avec la bibliothèque BERKIOS CODE « pdfreader ».",
    { width: 900, height: 690, background: "#f8fafc" }, "Liseuse", widgets, [lib("pdfreader")]);
}

// ───────────── 04 — Fiche de lecture : citation, temps restant, export ─────────────
{
  const k = kit("# BERKIOS CODE — script du composant (bibliothèques : pdfreader, datetime, systeme)\n");
  const widgets = [
    k.onLoad("titre", "Fiche de lecture PDF", 24, 20, 700, 46, lines("quand chargement", '  set "total" "40"', '  set "minutes" "2"', '  pdf-reprendre "fiche-pdf" "page"')),
    k.input("document", "Titre du document", 24, 90, 560),
    k.input("page", "Page lue", 600, 90, 276, "number"),
    k.input("total", "Nombre de pages", 24, 160, 200, "number"),
    k.input("minutes", "Minutes par page", 240, 160, 200, "number"),
    k.input("restant", "Temps restant (min)", 456, 160, 200),
    k.input("heures", "Soit (HH:MM:SS)", 672, 160, 204),
    k.button("calculer", "Calculer le temps restant", 24, 230, 260, lines("quand clic", '  obligatoire "page" "total" "minutes"', '  pdf-temps-restant "page" "total" "minutes" "restant"', '  set "$soixante" "60"', '  calculate "$secondes" "restant" * "$soixante"', '  formater-duree "$secondes" "heures"')),
    k.input("extrait", "Extrait recopié", 24, 300, 852),
    k.input("citation", "Citation", 24, 370, 852),
    k.button("citer", "Composer la citation", 24, 440, 220, lines("quand clic", '  obligatoire "document" "page" "extrait"', '  pdf-citation "citation" "document" "page" "extrait"')),
    k.button("copier", "Copier", 260, 440, 140, lines("quand clic", '  obligatoire "citation"', '  copier-valeur "citation"')),
    k.button("exporter", "Exporter (.txt)", 416, 440, 180, lines("quand clic", '  obligatoire "citation"', '  exporter-texte "citation-pdf.txt" "citation"')),
    k.button("memoriser", "Mémoriser la page", 612, 440, 264, lines("quand clic", '  obligatoire "page"', '  pdf-memoriser "fiche-pdf" "page"', '  message "Page mémorisée."')),
    k.label("aide", "Exemple de la bibliothèque « pdfreader » associée à « datetime » et « systeme » : pdf-temps-restant, pdf-citation et pdf-memoriser viennent de pdfreader ; formater-duree vient de datetime ; copier-valeur et exporter-texte viennent de systeme. L'extrait se recopie à la main depuis le PDF lu ailleurs : BERKIOS CODE n'extrait pas encore le texte d'un PDF.", 24, 510, 852, 90),
  ];
  write("04-fiche-lecture-pdf.berkios.json", "Fiche de lecture PDF (bibliothèque pdfreader)",
    "Temps de lecture restant, citation avec numéro de page, copie et export — avec les bibliothèques BERKIOS CODE « pdfreader », « datetime » et « systeme ».",
    { width: 900, height: 620, background: "#f8fafc" }, "Fiche de lecture", widgets, [lib("pdfreader"), lib("datetime"), lib("systeme")]);
}
