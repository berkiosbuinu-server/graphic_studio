// Génère libraries-repo/libraries/pdflab.bkl (bibliothèque BERKIOS CODE « pdfLab ») et docs/commandes.
// Usage : node scripts/build-bibliotheque-pdflab.mjs   (depuis la racine du projet)
// Chaque commande est une macro qui appelle la commande native `pdf <action> …` (moteur pdfLab, dossier pdflab/).
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// [id, noms FR/EN, usage, résumé, min, max, action native]
const C = [
  ["nouveau", ["pdf-nouveau", "pdf-new"], 'pdf-nouveau "Titre"', "Démarre un nouveau document (efface le précédent) ; le titre sert aussi aux métadonnées.", 0, 1, "nouveau"],
  ["titre", ["pdf-titre", "pdf-title"], 'pdf-titre "Facture n° 12"', "Grand titre du document.", 1, 1, "titre"],
  ["sous-titre", ["pdf-sous-titre", "pdf-subtitle"], 'pdf-sous-titre "Client : Awa"', "Sous-titre gris sous le titre.", 1, 1, "sous-titre"],
  ["section", ["pdf-section", "pdf-heading"], 'pdf-section "Détail"', "Titre de section (apparaît dans le plan et le sommaire).", 1, 1, "section"],
  ["sous-section", ["pdf-sous-section", "pdf-subheading"], 'pdf-sous-section "Lignes"', "Titre de sous-section.", 1, 1, "sous-section"],
  ["texte", ["pdf-texte", "pdf-text"], 'pdf-texte "Bonjour <b>Awa</b>" "justifie"', "Paragraphe (balises <b> <i> <u> <font color=…> <a href=…> <br/> acceptées) ; 2e argument facultatif : gauche, centre, droite, justifie.", 1, 2, "texte"],
  ["note", ["pdf-note"], 'pdf-note "Paiement sous 30 jours"', "Petite note grise.", 1, 1, "note"],
  ["bloc-citation", ["pdf-bloc-citation", "pdf-blockquote"], 'pdf-bloc-citation "Texte cité"', "Paragraphe de citation encadré.", 1, 1, "citation"],
  ["puces", ["pdf-puces", "pdf-bullets"], 'pdf-puces "un;deux;trois"', "Liste à puces (éléments séparés par des points-virgules).", 1, 1, "puces"],
  ["numerotee", ["pdf-numerotee", "pdf-numbered"], 'pdf-numerotee "un;deux;trois"', "Liste numérotée.", 1, 1, "numerotee"],
  ["tableau", ["pdf-tableau", "pdf-table"], 'pdf-tableau "Désignation;Qté;Prix|Clavier;2;45,00"', "Tableau : lignes séparées par | ou retour à la ligne, cellules par ; (la 1re ligne est l'en-tête). Accepte aussi du CSV ou du JSON. 2e argument « sans-entete » facultatif.", 1, 2, "tableau"],
  ["total", ["pdf-total", "pdf-totals"], 'pdf-total "Total;;109,90"', "Ajoute une ligne de total au dernier tableau.", 1, 1, "total"],
  ["fiche", ["pdf-fiche", "pdf-keyvalue"], 'pdf-fiche "Client;Awa|Date;12/11"', "Tableau clé / valeur sur deux colonnes.", 1, 1, "fiche"],
  ["image", ["pdf-image"], 'pdf-image "$logo" 40', "Insère une image PNG/JPEG (adresse data: ou variable) ; largeur en mm facultative.", 1, 2, "image"],
  ["graphique", ["pdf-graphique", "pdf-chart"], 'pdf-graphique "barres" "Jan;Fév;Mar" "10;25;15" "Ventes"', "Graphique : barres, courbe ou secteurs ; libellés et valeurs séparés par ;.", 3, 4, "graphique"],
  ["code-barres", ["pdf-code-barres", "pdf-barcode"], 'pdf-code-barres "F-2026-001"', "Code-barres Code 128.", 1, 1, "code-barres"],
  ["qr", ["pdf-qr", "pdf-qrcode"], 'pdf-qr "https://exemple.org" 30 M', "QR code (taille en mm, niveau de correction L/M/Q/H).", 1, 3, "qr"],
  ["champ", ["pdf-champ", "pdf-field"], 'pdf-champ "nom" "Votre nom" "" 80 8', "Champ texte de formulaire PDF (nom, libellé, valeur, largeur et hauteur en mm, multiligne).", 1, 6, "champ"],
  ["case-a-cocher", ["pdf-case", "pdf-checkbox"], 'pdf-case "accepte" "J\'accepte" oui', "Case à cocher de formulaire PDF.", 1, 3, "case-a-cocher"],
  ["liste-deroulante", ["pdf-liste", "pdf-select"], 'pdf-liste "pays" "France;Bénin;Togo" "Pays" "Bénin"', "Liste déroulante de formulaire PDF (choix séparés par ;).", 2, 4, "liste-deroulante"],
  ["code", ["pdf-code", "pdf-pre"], 'pdf-code "ligne 1\\nligne 2"', "Bloc de code (police à chasse fixe).", 1, 1, "code"],
  ["espace", ["pdf-espace", "pdf-space"], "pdf-espace 10", "Espace vertical en mm.", 0, 1, "espace"],
  ["ligne", ["pdf-ligne", "pdf-rule"], "pdf-ligne", "Filet horizontal.", 0, 0, "ligne"],
  ["saut-page", ["pdf-saut-page", "pdf-page-break"], "pdf-saut-page", "Force une nouvelle page.", 0, 0, "saut-page"],
  ["sommaire", ["pdf-sommaire", "pdf-toc"], 'pdf-sommaire "Sommaire"', "Sommaire automatique des sections, avec numéros de page cliquables.", 0, 1, "sommaire"],
  ["format", ["pdf-format", "pdf-pagesize"], 'pdf-format "A4"', "Format de page : A3, A4, A5, Letter, Legal.", 1, 1, "format"],
  ["orientation", ["pdf-orientation"], 'pdf-orientation "paysage"', "portrait ou paysage.", 1, 1, "orientation"],
  ["marges", ["pdf-marges", "pdf-margins"], "pdf-marges 20", "Marges en mm (une valeur, ou gauche droite haut bas).", 1, 4, "marges"],
  ["auteur", ["pdf-auteur", "pdf-author"], 'pdf-auteur "Awa Diop"', "Auteur (métadonnées du PDF).", 1, 1, "auteur"],
  ["sujet", ["pdf-sujet", "pdf-subject"], 'pdf-sujet "Facturation"', "Sujet (métadonnées du PDF).", 1, 1, "sujet"],
  ["couleur", ["pdf-couleur", "pdf-accent"], 'pdf-couleur "#0f766e"', "Couleur d'accentuation (titres, en-têtes de tableau).", 1, 1, "couleur"],
  ["police", ["pdf-police", "pdf-font"], 'pdf-police "times"', "Famille : helvetica, times ou courier.", 1, 1, "police"],
  ["entete", ["pdf-entete", "pdf-header"], 'pdf-entete "Ma société" "" "{date}"', "En-tête de page (1 texte centré, ou gauche centre droite). Variables : {page} {pages} {titre} {date} {auteur}.", 1, 3, "entete"],
  ["pied", ["pdf-pied", "pdf-footer"], 'pdf-pied "Merci de votre confiance"', "Pied de page (même syntaxe que l'en-tête).", 1, 3, "pied"],
  ["numerotation", ["pdf-numerotation", "pdf-page-numbers"], 'pdf-numerotation "oui"', "Active ou coupe « Page x / y ».", 0, 1, "numerotation"],
  ["filigrane", ["pdf-filigrane", "pdf-watermark"], 'pdf-filigrane "BROUILLON"', "Texte en filigrane en travers de chaque page.", 1, 1, "filigrane"],
  ["proteger", ["pdf-proteger", "pdf-protect"], 'pdf-proteger "ouvrir123" "admin456" "copie,modification"', "Chiffre le PDF (AES-128) : mot de passe d'ouverture, mot de passe propriétaire, droits interdits (copie, modification, impression, annotation).", 1, 3, "proteger"],
  ["nom", ["pdf-nom", "pdf-filename"], 'pdf-nom "facture-12.pdf"', "Nom du fichier proposé au téléchargement.", 1, 1, "nom"],
  ["generer", ["pdf-generer", "pdf-build"], 'pdf-generer "$pages"', "Construit le PDF ; écrit le nombre de pages dans la cible.", 1, 1, "generer"],
  ["pages", ["pdf-pages", "pdf-page-count"], 'pdf-pages "$n"', "Écrit le nombre de pages du PDF dans la cible.", 1, 1, "pages"],
  ["apercu", ["pdf-apercu", "pdf-preview"], "pdf-apercu", "Ouvre la fenêtre d'aperçu (avec boutons Imprimer et Télécharger).", 0, 0, "apercu"],
  ["imprimer", ["pdf-imprimer", "pdf-print"], "pdf-imprimer", "Ouvre la boîte d'impression du système avec le PDF.", 0, 0, "imprimer"],
  ["telecharger", ["pdf-telecharger", "pdf-download"], 'pdf-telecharger "facture.pdf"', "Télécharge / enregistre le PDF sur l'appareil.", 0, 1, "telecharger"],
  ["ouvrir", ["pdf-ouvrir", "pdf-open"], "pdf-ouvrir", "Ouvre le PDF dans un nouvel onglet.", 0, 0, "ouvrir"],
];
const lib = {
  format: "berkios-library/1", id: "pdflab", version: "1.0.0", title: "pdfLab (génération de PDF par le code)",
  description: "Génère des PDF depuis le code des composants (inspiré de ReportLab) : titres, textes, listes, tableaux, graphiques, code-barres, en-têtes, pieds, sommaire, aperçu, impression et téléchargement.",
  author: "BERKIOS", license: "MIT", permissions: ["impression", "fichiers"],
  commands: C.map(([id, names, usage, summary, min, max, action]) => ({
    id, names, usage, summary, minArgs: min, maxArgs: max,
    body: [`pdf ${action}${Array.from({ length: max }, (_, i) => ` %${i + 1}`).join("")}`],
  })),
};
// les arguments facultatifs absents deviennent des textes vides : la commande native les ignore
writeFileSync(path.join(root, "libraries-repo/libraries/pdflab.bkl"), JSON.stringify(lib, null, 2) + "\n");
console.log(`✓ pdflab.bkl : ${lib.commands.length} commandes`);
