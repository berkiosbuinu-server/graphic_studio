# BERKIOS GRAPHIC v0.7.71 — Moteur responsive

## Nouveautés
- **Ancrages** (panneau Propriétés d'un composant) : gauche, droite, haut, bas. Gauche + droite étire, droite seule suit le bord droit, aucun ancrage centre. Défaut inchangé (haut + gauche), donc les anciens projets se comportent comme avant.
- **Disposition de l'interface** (panneau Interface) : mode absolu / flex / grille, direction, alignement, répartition, colonnes, espacement, points de rupture mobile et tablette.
- **Aperçu multi-appareils** : sélecteur Mobile 390×844, Tablette 820×1180, Bureau 1440×900 (visible en mode Aperçu). L'éditeur reste en positionnement libre.
- **Flutter généré** : même logique (`LayoutBuilder`, `_anchoredRect`, flex avec poids `grow`, grille adaptative, ligne → colonne sous la rupture mobile). `windowSettings.minWidth/minHeight` déclenchent un défilement quand la fenêtre est plus petite.

## Règles des points de rupture
- Largeur < rupture mobile (défaut 600) : une ligne flex devient une colonne ; la grille passe à 1 colonne.
- Largeur < rupture tablette (défaut 900) : la grille est limitée à 2 colonnes.

## Corrections
- `syncActiveInterface` ne recopiait pas la disposition : elle était perdue en changeant d'interface.
- `binding: {}` n'est plus traité comme une liaison invalide (l'exemple Application météo se génère de nouveau).
- Versions alignées (`scripts/check-consistency.mjs` passe).

## Tests
- Studio : 245/246 (10 nouveaux dans `tests/responsive.test.ts`) ; reste le test 108 FilePicker déjà signalé en 0.7.70.
- Bridge : 68/68 (nouveau test de génération responsive). Compilateur : 83/83. Desktop : 22/22.

## Limites
- Le Dart généré n'a pas été compilé ici (pas de SDK Flutter) : contrôle structurel uniquement. À valider avec `flutter analyze` puis un build Windows/Android.
- Le Studio n'a pas été lancé dans un navigateur (Vite non installé ici) : typage `tsc` et tests unitaires uniquement.
- Flex en ligne avec poids (`grow`) : la somme des largeurs fixes ne doit pas dépasser la fenêtre.
- Les types d'interface (dialogue, bottom sheet, popover, toast…) et le tiroir sur 4 côtés ne font pas partie de cette version.
