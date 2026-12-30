# BERKIOS GRAPHIC v0.7.263 — Impression/PDF, persistance, voix et saisie liée dans l'application Flutter

## Contexte
La v0.7.262 listait quatre limites de l'application Flutter exportée qui embarque un classeur Excel. Cette version les traite.

## Ce qui change
### 1. Impression et export PDF d'une feuille (`feuille-imprimer`, `feuille-exporter-pdf`)
- `excelEmbedConfig` embarque aussi la mise en page utile : plage utilisée (`range`), zone d'impression / orientation / papier (`print`), fusions, largeurs et hauteurs, lignes et colonnes masquées, et un style compact par cellule (`styles` : gras, alignement, fond uni, bordure).
- `berkios_excel_host.dart` : `printJob({file})` construit un `SheetPrintJob` de la feuille active — zone d'impression (sinon plage utilisée), cellules, fusions, dimensions en points. Nom du PDF : celui du code VBA sans chemin, « .pdf » ajouté, sinon « Feuille.pdf ».
- `berkios_sheet_pdf.dart` (nouveau, paquet `pdf`) : rend la zone sur une page (A4 par défaut, Lettre / Légal / A3 selon le papier importé, paysage si demandé), mise à l'échelle pour tenir sur la page, jamais agrandie.
- Application : `feuille-imprimer` ouvre la boîte d'impression du système (paquet `printing`) ; `feuille-exporter-pdf` écrit `Documents/BERKIOS/<nom>.pdf` sur ordinateur (chemin affiché) ou ouvre le partage sur mobile. Toute erreur est remontée au script (`BerkiosHostError`), jamais un faux succès.

### 2. Persistance du classeur entre deux lancements
- `exportState()` / `restoreState()` : cellules (valeur + formule), plages des tableaux (lignes ajoutées / supprimées, tri) et état des feuilles. Le fichier `berkios-workbook-state.json` est dans le dossier de support de l'application.
- Sauvegarde différée (250 ms) après chaque modification, immédiate à `classeur-enregistrer`, et avant `application-quitter`. Écriture atomique (fichier temporaire puis renommage). Une erreur d'écriture est affichée.
- L'état est rechargé **avant** les événements de chargement. Il porte une empreinte du classeur embarqué : si l'application est régénérée avec un classeur différent, l'ancien état est ignoré (jamais appliqué à un autre classeur).
- Choix : sauvegarde automatique (une application exportée n'a pas de question « Enregistrer ? » à la fermeture).

### 3. Synthèse vocale (`dire`)
- `host.speak` branché sur `flutter_tts` (voix du système). Une plateforme sans moteur vocal affiche un avertissement au lieu d'ignorer la commande en silence.

### 4. Champ de saisie lié à une cellule
- `excelCell` sur un champ de saisie : la cellule est affichée dans le champ, chaque frappe réécrit la cellule (`writeCell`, formules recalculées, affichage rafraîchi) ; un champ vidé vide la cellule ; le texte du composant sert de texte d'aide.
- Le champ n'est resynchronisé que si la cellule change ailleurs (macro, autre composant), jamais pendant la frappe. Les affectations de script (valeur du composant) réécrivent aussi la cellule.

## Dépendances ajoutées au `pubspec.yaml` généré
`pdf: ^3.11.1`, `printing: ^5.13.1`, `flutter_tts: ^4.2.0` (contraintes écrites sans accès à pub.dev : à confirmer avec `flutter pub get`).

## Tests
- `bridge/tests/generator.test.mjs` : 38/38 (+1 : embarquement de la mise en page, branchements Dart, dépendances, structure Dart).
- `bridge/runtime/dart_tests/test/excel_host_test.dart` : 8 tests Dart ajoutés (travail d'impression, fusion / colonne masquée / styles, nom du PDF, `writeCell`, `dire`, aller-retour de l'état, rejet d'un état d'un autre classeur, sauvegarde différée / immédiate / en erreur).
- La suite complète du Bridge a 5 échecs identiques à ceux de l'archive d'origine (fichiers d'exemples absents de l'archive : `examples/code-composants/…`) ; aucun nouvel échec.

## Limites (non masquées)
- **Jamais compilé ici** : pas de SDK Dart / Flutter ni d'accès à pub.dev. Vérifié : structure Dart (`checkDartStructure`), tests Node, relecture. À faire sur votre poste : `cd bridge/runtime/dart_tests && dart pub get && dart test`, puis `flutter analyze` et `flutter build windows` sur un projet généré. Les tests Dart ajoutés n'ont pas été exécutés.
- PDF : polices Helvetica intégrées (caractères Latin-1), **pas de format de nombre ni de date** (valeurs affichées brutes, dates en AAAA-MM-JJ), pas d'images ni de formes, une seule page (mise à l'échelle) ; seule la première zone d'impression est utilisée.
- `printing` sur Windows télécharge PDFium au premier build (accès réseau nécessaire à ce moment-là).
- La sauvegarde automatique écrit dans le dossier de support de l'application, pas dans le fichier .xlsx d'origine.
- Les options du ruban (`app.option`) restent ignorées ; tri : collation française toujours non complète.
