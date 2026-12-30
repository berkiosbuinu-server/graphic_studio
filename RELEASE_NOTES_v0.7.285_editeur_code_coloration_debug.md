# BERKIOS GRAPHIC — Éditeur BERKIOS CODE : coloration, débogage, aides à la saisie

## Coloration syntaxique (nouveau module `studio/src/model/code-highlight.ts`)
- Commentaires (`#`, `//`), chaînes avec interpolations `{$variable}`, variables `$x`, nombres, couleurs `#rrggbb`, opérateurs.
- Mots structurels (`quand`, `fonction`, `local`, `alors`, `sinon`, `fois`…), événements, commandes (reconnues par le moteur d'exécution lui-même, bibliothèques actives comprises), fonctions déclarées (locales ou héritées de l'interface).
- Mode `.bk` (code du projet) : mots-clés, types de composants et valeurs issus des lexiques français et anglais du compilateur.
- Technique : calque coloré derrière la zone de saisie (le curseur, la sélection et la saisie restent natifs). Si la coloration échoue, le texte brut redevient visible.

## Débogage
- Analyse en direct (250 ms après la dernière frappe) : ligne fautive soulignée en ondulé, pastille rouge/orange dans la gouttière, infobulle du message.
- Panneau **Problèmes** : tous les problèmes sont listés (avant : seulement le premier) ; clic = saut à la ligne ; **F8 / Maj+F8** = problème suivant / précédent.
- « Vérifier » : en mode composant/interface, liste complète ; en mode projet, les diagnostics du compilateur réel (ligne, colonne, code) sont placés sur le code.
- Pied d'éditeur : compteur d'erreurs/avertissements, position `Ln, Col`, indicateur « ● Modifié ».
- Un script vide ou sans événement est un avertissement, plus une erreur.

## Aides à la saisie
- Entrée : conserve l'indentation, ajoute un niveau après `quand`, `fonction`, `toutes les…:` (et blocs du mode `.bk`).
- Tab / Maj+Tab sur une ou plusieurs lignes ; Ctrl+/ commente ; Ctrl+S enregistre ; Ctrl+Entrée vérifie.
- Guillemets appariés (sélection entourée, saisie « par-dessus », Retour arrière supprime la paire), sauf dans un commentaire.
- Ligne courante surlignée.

## Corrections
- **Ctrl+Z** : Tab et l'insertion de modèles effaçaient l'historique d'annulation ; ils passent maintenant par l'historique natif.
- Fermer l'éditeur (bouton ou Échap) avec des modifications non enregistrées demande confirmation (boîte intégrée `askConfirm`).
- Les toasts et boîtes de dialogue s'affichaient **derrière** l'éditeur : le message « Code enregistré » n'était jamais visible.
- Le modèle « Pour… » était un doublon de « Répéter N fois » : c'est maintenant une vraie boucle à compteur.
- La gouttière reconstruisait tous les numéros à chaque défilement : elle est désormais simplement synchronisée (sans recalcul) et tient compte de la barre de défilement horizontale.

## Fichiers
`studio/src/model/code-highlight.ts` (nouveau), `studio/src/main.ts`, `studio/src/style.css`, `studio/tests/code-highlight.test.ts` (9 tests).
Relancer `npm run build` (ou `npm run dev`) dans `studio/` pour régénérer `dist/`.
