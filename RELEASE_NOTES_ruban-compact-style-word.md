# Ruban compact, dans l'esprit de Microsoft Word

Objectif : donner le maximum de place à l'éditeur (canevas).

- **Petites icônes + libellé sur une ligne** (icône 16 px, texte 11,5 px), empilées sur **3 rangées** par groupe, comme Word.
- **Grands boutons** (icône 24 px) seulement pour l'action principale d'un groupe : classe `rb-btn-lg` (Enregistrer, Module, Modèles et API, Ouvrir l'éditeur de code) ou automatiquement quand un groupe n'a qu'un ou deux boutons.
- **Onglets** 42 → 28 px ; bouton Fichier et menu Exécuter plus bas ; titres de groupe discrets.
- **Hauteur du ruban** : 135–203 px (selon l'onglet) → **114 px constant** ; plus de défilement horizontal sauf dans Déploiements.
- **Composants de base / Dessin** : colonnes de 3 petits boutons. **Déploiements** : réglages sur une ligne.
- **Zone d'édition** : en-tête, marge du canevas, barre d'état et pied du Studio réduits.
- **Écran tactile et téléphone** : inchangé (cibles de toucher généreuses). Règles sous `@media (pointer: fine) and (min-width: 701px)`.

Fichiers : `studio/src/ribbon-compact.css` (nouveau, importé dans `android-shell.ts` après `ribbon-modern.css`), `studio/src/main.ts` (4 boutons `rb-btn-lg`).
Réglage : hauteur d'un petit bouton = `--rc-row` (22 px) dans `.ribbon`.
