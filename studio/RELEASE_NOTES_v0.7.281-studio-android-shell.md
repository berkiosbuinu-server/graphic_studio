# v0.7.281 — Studio responsive, coque « Android Studio »

Le Studio adopte la disposition d'Android Studio et s'adapte à trois classes de fenêtre
(mêmes seuils partout : `model/shell-layout.ts`, `android-shell.css`, `COMPACT_QUERY` de main.ts).

| Largeur | Classe | Disposition |
|---|---|---|
| > 1180 px | expanded | Rails d'outils à gauche (Projet · Interfaces · Palette · Calques · Code · Déployer) et à droite (Propriétés). Une seule fenêtre d'outils ancrée par côté, redimensionnable. |
| 601–1180 px | medium | Rail à gauche (Propriétés incluse) ; les fenêtres d'outils sont des tiroirs au-dessus de l'éditeur, un seul à la fois. |
| ≤ 600 px | compact | Barre de navigation basse (Interfaces · Palette · Canevas · Calques · Propriétés), feuilles du bas avec poignée à glisser, ruban « à la demande », menu ⋮. |

## Nouveautés
- **Rails de fenêtres d'outils** : cliquer ouvre / change d'outil / referme, comme dans Android Studio.
- **Barre d'outils de l'éditeur** au-dessus du canevas : mode (Éditeur / Aperçu / Application / Web), appareil simulé, zoom, aimantation, grille.
- **Bouton ▶ Exécuter** vert dans la barre de titre (ouvre le mode Application).
- **Onglet de document** (nom de l'interface) et **barre d'état** denses.
- **Raccourcis** : Alt+1…4 (Projet, Interfaces, Palette, Calques), Alt+5 (Propriétés), Ctrl+Maj+F12 (masquer toutes les fenêtres d'outils).
- Téléphone : réglages secondaires (Profil, Berkios AI, Langue, Design app, Thème) dans le menu ⋮ ; ruban qui s'ouvre par-dessus le canevas et se referme après une commande ; glisser la poignée vers le bas ferme une feuille.
- Compatible RTL (arabe), thèmes clair/sombre du Studio (variables `--surface`, `--line`, `--blue`…), zones de sécurité (encoche / barre de gestes), `100dvh`.

## Principe technique
Aucune réécriture de `main.ts` : la coque (`android-shell.ts`) **déplace** les nœuds existants (jamais de clone), donc tous
les gestionnaires restent actifs, et pilote l'état de `main.ts` via ses propres boutons (`#btn-sidebar`, `#btn-inspector`).
Toutes les règles CSS sont préfixées `body.as-shell` : retirer cette classe (ou le `<script>` dans index.html) restaure l'interface d'origine.

## Fichiers
- `studio/src/android-shell.ts`, `studio/src/android-shell.css`, `studio/src/model/shell-layout.ts`
- `studio/tests/shell-layout.test.ts` (7 tests)
- `studio/index.html` : script de la coque + `viewport-fit=cover`
