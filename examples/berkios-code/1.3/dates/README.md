# Application — Réservations & rendez-vous (composant Sélecteur de date)

`reservations-datepicker.berkios.json` : une application dont les **cinq styles du sélecteur de date** sont lus et réglés par le code BERKIOS. Une interface, 50 composants, 6 sélecteurs (un par style, plus la boîte à outils).

## Ce que l'application montre
| Style | Composant | Ce que fait le code |
|---|---|---|
| **Calendrier** (mode plage) | `sejour` | Arrivée puis départ : `dp-etat` (`debut` → `plage`), `dp-debut`, `dp-fin`, `dp-duree … nuits`, tarif selon la chambre (`choisir`, `produit`, `monnaie`), `dp-effacer` après la réservation. 25 décembre et 1ᵉʳ janvier fermés (dates désactivées, repères rouges). Bouton « 3 nuits dès demain » : `dp-plage "sejour" "demain" "+4"`. |
| **Déroulant** (×2, liés) | `commande`, `livraison` | La livraison ne peut pas précéder commande + 3 jours : `dp-lire`, `ajouter-jours`, `dp-limites "livraison" "{$d}" ""`. Dimanche désactivé. Une livraison devenue impossible est effacée automatiquement. |
| **Bande de semaine** | `rdv` | 5 jours, week-ends désactivés, jours « complets » repérés (`dp-marquer … "Complet" orange`) et désactivés (`dp-dates-desactivees`) **par le code, à partir d'aujourd'hui**. Boutons Demain / +1 semaine / Effacer (`dp-definir "rdv" "+7"`). |
| **Listes** jour / mois / année | `naissance` | L'événement n'a lieu que lorsque les trois listes sont remplies ; l'âge est calculé (`dp-lire` puis `age`), message pour un mineur. Années futures exclues (`dpMax = aujourd'hui`). |
| **Molettes** (au départ) | `demo` | **Boîte à outils** : les boutons changent le style (`dp-style`), les jours désactivés (`dp-jours-desactives`), les numéros de semaine, la langue, le mode plage et la couleur (`dp-option`, `dp-mode`) du même composant. |

Côté utilisateur, sans code : saisie au clavier dans le champ déroulant (`25/12/2026`, `demain`, `+7`), flèches / Début / Fin / Page haut-bas dans la grille, Échap pour fermer, molette de la souris sur les molettes, listes natives sur mobile, calendrier qui reste dans l'écran.

## Utilisation
**Fichier → Importer** dans le Studio, puis **Aperçu**. Régénération du fichier : `node scripts/build-datepicker-example.mjs`.

## Pièges rencontrés (à connaître)
- Le script de l'interface se déclenche par `quand chargement` d'un composant (ici `sejour`) ; les fonctions sont ensuite appelées par les événements `quand changement` et `quand clic`.
- En **mode plage**, `quand changement` a lieu **à chaque étape** (arrivée, puis départ). Le code distingue les deux avec `dp-etat` (`debut` ou `plage`).
- Les commandes `dp-*` modifiées par le code **ne déclenchent pas** `quand changement` (pas de boucle) : appelez vous-même la fonction de mise à jour, comme `maj_rdv` après `dp-definir`.
- Dans les commandes `dp-*`, les mots-clés (`weekend`, `nuits`, `long`, `faux`…) sont lus tels quels ; une valeur variable s'écrit `$variable` ou `{$variable}`.
- `dp-mode … plage` est refusé pour les styles molettes et listes (message clair) : choisissez d'abord un style déroulant, calendrier ou bande.

## Limites (non masquées)
- Testé par simulation (`studio/tests/example-datepicker.test.ts`, 11 tests, horloge figée) avec le vrai interpréteur et de vrais sélecteurs. Le Studio lui-même n'a pas pu être lancé dans l'environnement de développement (dépendances npm absentes) : les rendus et interactions ont été vérifiés dans Chromium via l'**export site web**, qui exécute le même moteur.
- L'export **Flutter** ne gère pas encore ce composant (rendu comme texte, avertissement explicite au moment de la génération) ; les commandes `dp-*` y sont indisponibles.
- L'export **site web** publie les sélecteurs actifs (clic, clavier, molette), mais un site statique n'exécute pas le code BERKIOS : cette application, qui repose sur les scripts, n'y serait qu'une page de sélecteurs sans logique.
