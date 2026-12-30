# Sélecteur de date moderne (DatePicker) — v0.7.309

Composant **Sélecteur de date** : cinq styles modernes et adaptatifs, utilisables à la souris, au toucher et au clavier, et **pilotables par le code BERKIOS** (commandes `dp-*`). Moteur : `studio/src/model/datepicker.ts` (module pur, sans DOM) ; le Studio et l'export site web exécutent le même code.

## Les 5 styles
| Style (`dpStyle`) | Catalogue | Usage |
|---|---|---|
| `popup` — Déroulant | *Sélecteur de date moderne — Déroulant* | Champ de saisie (`25/12/2026`, `demain`, `+7`) + calendrier flottant (mois, années, raccourcis). Passe au-dessus du champ ou se décale s'il manque de place. |
| `inline` — Calendrier | *… — Calendrier* | Calendrier toujours visible, cellules qui s'adaptent à la largeur, numéros de semaine, plage. |
| `strip` — Bande de semaine | *… — Bande de semaine* | Jours en ligne (3 à 14), défilement tactile, idéal sur petit écran. |
| `wheel` — Molettes | *… — Molettes* | Trois colonnes jour / mois / année : clic, flèches haut/bas, molette de la souris. |
| `fields` — Listes | *… — Listes* | Trois listes natives (accessibles, naturelles sur mobile) : date de naissance. |

Le style se change à tout moment (propriété **Style**, ou `dp-style` par le code) ; la taille par défaut suit le style tant que vous ne l'avez pas modifiée.

## Propriétés (panneau de propriétés → « Sélecteur de date »)
Sélection (une date / une plage — styles déroulant, calendrier, bande), date de départ (`2026-12-25`, `aujourd'hui`, `demain`, `+7`…), date minimale / maximale, format d'affichage (`JJ/MM/AAAA`, `yyyy-MM-dd`, `d MMMM yyyy`, `long`…), langue (fr / en), premier jour de la semaine, densité, couleur d'accent, texte d'indication, boutons Aujourd'hui / Effacer, raccourcis (demain, 7 derniers jours…), numéros de semaine ISO, lecture seule, **jours désactivés** (`samedi, dimanche`, `weekend`), **dates désactivées** (`2026-12-25, 2026-12-30..2027-01-02`), **repères** (une ligne `date|libellé|couleur`), années min/max (molettes et listes), jours affichés (bande).

La valeur lue par le code (`{Composant}`) est `AAAA-MM-JJ`, ou `début / fin` en mode plage. `définir` sur le composant accepte les mêmes formes.

## Formats
Jetons : `yyyy yy MMMM MMM MM M dddd ddd dd d`, texte libre entre crochets (`[le] d MMMM`). Raccourcis français : `JJ/MM/AAAA`. Mots-clés : `court`, `moyen`, `long`, `iso`.
Lecture de dates : ISO, `25/12/2026` (`12/25/2026` en anglais), `25 décembre 2026`, `vendredi 25 décembre 2026`, `December 25, 2026`, `aujourd'hui`, `demain`, `hier`, `+7`, `-3 jours`, `+2 semaines`, `+1 mois`, `+1 an`. Une date impossible (`31/02/2026`) est refusée avec un message précis.

## Les 23 commandes (catégorie « Sélecteur de date »)
Alias français `dp-…` et anglais `datepicker-…`. Le premier argument est toujours le composant.

| Commande | Rôle |
|---|---|
| `dp-style "D" deroulant\|calendrier\|bande\|molette\|listes` | change le style |
| `dp-mode "D" simple\|plage` | date seule ou plage |
| `dp-option "D" nom valeur` | format, langue, premier-jour, semaines, aujourdhui, effacer, raccourcis, lecture-seule, indice, accent, densite, annee-min, annee-max, jours-bande |
| `dp-limites "D" min max` | limites (`""` = sans limite) |
| `dp-jours-desactives "D" "samedi, dimanche"` | jours de la semaine désactivés (`aucun` = tous actifs) |
| `dp-dates-desactivees "D" "liste"` | dates et périodes `début..fin` désactivées |
| `dp-marquer "D" dates [libellé] [couleur]` / `dp-marques-effacer "D"` | repères colorés |
| `dp-definir "D" date` / `dp-effacer "D"` / `dp-aujourdhui "D"` | choisir / effacer |
| `dp-plage "D" début fin` | règle une plage (mode plage requis) |
| `dp-lire "D" "$r" [format]` | lit la date (`affiche` = format du composant) |
| `dp-debut`, `dp-fin "D" "$r" [format]` | extrémités de la plage |
| `dp-duree "D" "$r" [jours\|nuits\|semaines\|mois]` | durée de la plage |
| `dp-deplacer "D" n jour\|semaine\|mois\|annee` | décale la date ou la plage |
| `dp-afficher "D" date` | affiche un mois sans choisir |
| `dp-ouvrir "D"` / `dp-fermer "D"` | calendrier du style déroulant |
| `dp-rempli "D" "$r"` | `oui` / `non` |
| `dp-jour-semaine "D" "$r" [long\|court\|numero\|iso]` | jour de la semaine |
| `dp-etat "D" "$r"` | `vide`, `date`, `debut` (plage commencée) ou `plage` |

Règles : une date refusée (hors limites, jour désactivé, impossible) **ne modifie rien** et produit un message clair. Une date choisie qui devient indisponible après un changement de limites ou de jours désactivés est effacée. Les commandes `dp-*` ne déclenchent pas `quand changement`.

## Événement
`quand changement` a lieu à chaque modification de la sélection par l'utilisateur. En **mode plage**, il a donc lieu à l'arrivée puis au départ : `dp-etat` renvoie `debut` puis `plage`. Avec les listes, il n'a lieu que lorsque jour, mois et année sont choisis.

## Accessibilité et adaptation
Grille ARIA (`grid`, `gridcell`, `aria-selected`, `aria-disabled`, `aria-current`), nom accessible de chaque jour (« vendredi 25 décembre 2026, Noël »), un seul point d'entrée au clavier dans la grille. Clavier : flèches ±1 jour / ±7 jours, Début / Fin de semaine, Page haut / bas ±1 mois (Maj : ±1 an), Échap ferme. Les cellules, les polices et les cibles tactiles s'adaptent à la largeur du composant (requêtes de conteneur) et aux écrans tactiles ; thème sombre du Studio pris en charge ; animation désactivée si l'utilisateur le demande.

## Export site web
Les sélecteurs sont publiés avec une version lisible sans JavaScript, puis activés par `datepicker.js` (généré depuis le même moteur par `node scripts/generate-site-datepicker.mjs`). Un événement `berkios:datechange` (`detail.value`, `start`, `end`) et l'attribut `data-value` exposent le choix à la page.

## Limites connues
- **Flutter** : non pris en charge (rendu comme texte, avertissement à la génération) ; pas de port Dart faute de compilateur dans l'environnement de développement.
- Deux langues : français et anglais.
- Le Studio n'a pas pu être lancé dans l'environnement de développement ; la logique d'interface (clic, clavier, molette, saisie) est partagée avec l'export site, vérifié dans Chromium (voir `RELEASE_NOTES_v0.7.309_datepicker.md`).
