# Cartes et composants par code

Au lieu de dessiner à la main 7 composants × N cartes (comme dans l'ancien exemple « Utilisateurs » : 96 composants cachés, 12 cartes, 567 lignes de code), on décrit **une** carte dans une boucle ; le moteur crée les composants, calcule leur position et les redessine à chaque appel.

```
fonction actualiser_liste
  liste-taille "$noms" "$total"
  cartes "usr" pour "$i" de 1 a "$total" colonnes 4 largeur 265 hauteur 190 espace 20 x 40 y 262
    liste-element "$noms" "$i" "$nom"
    panneau "fond" 0 0 265 190 fond "#ffffff" bord "#e3e7ef" rayon 12
    label "nom" 16 14 233 26 "{$nom}" taille 17 gras
    bouton "mod" 16 142 72 34 "✏️ Modifier" fond "#3b5bdb" clic u_editer "{$i}"
```

Les lignes **en retrait** sous `cartes …` forment le corps : il s'exécute une fois par carte, et toutes les commandes du langage y restent utilisables (listes, `si`, calculs, appel de fonctions…).

## La boucle `cartes` (alias `cards`)

| Forme | Effet |
|---|---|
| `cartes "groupe" pour "$i" de 1 a "$total" …` | une carte par numéro (`$i` = 1, 2, 3…) |
| `cartes "groupe" pour "$élément" dans "$liste" [indice "$i"] …` | une carte par élément d'une liste (séparée par des virgules) ; `indice` donne la position |

Options de l'en-tête (toutes facultatives) : `colonnes` (1), `largeur` (240), `hauteur` (160), `espace` (16), `espace-x`, `espace-y`, `x`, `y` (0), `max` (200 ; 500 au plus).

- Le **nom du groupe** sert de préfixe : le composant `nom` de la carte 3 s'appelle `usr_3_nom` (utilisable avec `afficher`, `set`, `couleur`…).
- **Relancer la boucle remplace** les cartes du groupe : aucune « suppression » à écrire quand la liste rétrécit. `cartes-supprimer "groupe"` vide un groupe.
- Les coordonnées des composants du corps sont **relatives à la carte** (0 0 = coin haut gauche).
- Une boucle `cartes` ne peut pas être imbriquée dans une autre, ni suivre `si … alors`. `quitter` dans le corps ne termine que la carte en cours.

## Les composants par code

`panneau`, `label`, `bouton`, `champ`, `case-a-cocher`, `interrupteur`, `liste-deroulante`, `curseur` (anglais : `panel`, `label`, `button`, `field`, `checkbox`, `switch`, `dropdown`, `slider`), et `composant "type" …` pour le choix du type par nom. Syntaxe commune :

```
bouton "nom" x y largeur hauteur ["texte"] [options…] [clic commande …]
```

Options : `fond`, `couleur`, `bord`, `epaisseur`, `rayon`, `taille`, `gras`, `alignement gauche|centre|droite`, `options "a,b,c"` (listes), `visible oui|non`, et en dernier `clic …` ou `changement …` suivis de la commande à exécuter. `composant-supprimer "nom"` retire un composant créé par code.

### Clic dans une carte : les valeurs sont figées

`clic u_editer "{$i}"` : `{$i}` est remplacé **à la création** de la carte (le bouton de la carte 3 appelle `u_editer "3"`). Les autres références restent dynamiques et sont lues au moment du clic.

## Ce que sont ces composants

Des composants **temporaires** : ils existent pendant l'aperçu (ou l'exécution de l'application), sont rattachés à l'interface affichée, ne sont **jamais enregistrés** dans le projet et disparaissent quand on quitte l'interface (le code `quand chargement` / `demarrer` les recrée). Ils ne peuvent pas porter le nom d'un composant du projet. Plafond : 5 000 composants créés par code.

## Studio et Flutter

La même implémentation existe dans le Studio (`studio/src/model/component-builder.ts`, `component-ui-commands.ts`) et dans l'interpréteur Dart des applications générées (`bridge/runtime/berkios_builder.dart`, `berkios_script.dart`, hôte dans `bridge/generator.mjs`). Les tests `bridge/tests/script-cards-dart.test.mjs` vérifient que les tables, messages et limites sont identiques.

> **Non compilé ici** : le code Dart a été vérifié structurellement et par comparaison avec le Studio, mais aucun SDK Dart/Flutter n'était disponible. Lancez `flutter analyze` puis un essai de l'exemple sur un appareil avant publication.

Exemple complet : `examples/berkios-code/1.3/utilisateurs-cartes-par-code.berkios.json`.
