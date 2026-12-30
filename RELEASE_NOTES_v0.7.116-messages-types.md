# BERKIOS GRAPHIC v0.7.116 — Messages typés et fenêtres de dialogue

## Ajouts
- La commande `message` accepte un **type** : `message.info`, `message.succes`, `message.avertir`, `message.erreur`, `message.modal`, `message.confirmer`, `message.demander` (alias français et anglais : voir `formation/09-messages-et-dialogues.md`).
- **Fenêtre de dialogue (modal)** : `message.modal "Bienvenue"`, ou n'importe quel type avec l'option `modal` (`message.avertir "Stock bas" modal`). Le script attend la fermeture avant la commande suivante.
- **Confirmation** : `message.confirmer "Supprimer ?"` ouvre une fenêtre Oui / Non ; la réponse (`oui` ou `non`) est placée dans `$reponse` et dans une cible facultative (`message.confirmer "Supprimer ?" "$ok"`).
- **Saisie** : `message.demander "Votre nom ?" "Nom"` ; la saisie va dans `$reponse` et dans la cible (vide si annulé).
- **Conditions** : `alors commande …` (Oui / saisie validée) et `sinon commande …` (Non / annulé) sur la même ligne, ou `si "$reponse" = oui alors …` sur la ligne suivante. Un message typé fonctionne aussi derrière un `si` / `sauf-si` / `repeter` et dans une fonction.
- Options : `modal`, `bandeau`, `titre "…"`, `bouton "…"` / `boutons "Oui" "Non"`, `danger`, `dans "$cible"`.
- Forme avec parenthèses acceptée : `message.confirmer("Supprimer ?", "$ok")`.
- `oui` / `non` se comparent à `true` / `false` / `vrai` / `faux` (`si "$ok" = true …` marche donc aussi avec `message.confirmer`, et avec l'ancienne commande `confirmer`).
- Nouveau bandeau « avertissement » (orange) ; bandeau « succès » vert dans l'application Flutter.
- Studio : fenêtre de message avec icône et couleur selon le type, bouton Annuler masqué pour un message simple ; boutons « Message modal » et « Confirmer Oui/Non » dans la barre d'insertion de l'éditeur BERKIOS CODE.
- Runtime Dart (`berkios_script.dart`) et application générée (`messageDialog`, AlertDialog typée) : mêmes règles que le Studio.
- Nouvel exemple : `examples/code-composants/14-messages-types.berkios.json` ; nouvelle leçon `formation/09-messages-et-dialogues.md`.

## Compatibilité
- `message "texte"` (et `message Bonjour tout le monde`) est **inchangé** : bandeau d'information.
- Les anciennes commandes `confirmer "Question ?" "$ok"` (true / false) et `demander` sont inchangées.
- Aucune nouvelle commande dans le catalogue : `message.type` est une variante de `message`, le test de parité reste à 145 commandes. Les tables d'alias Dart n'ont pas changé (`generate-dart-script-tables.mjs --check` : à jour).

## Vérification
- Tests Studio : 569 réussis, 0 échec (`cd studio && npm test`) — 18 nouveaux tests dans `studio/tests/message-types.test.ts`.
- Tests Bridge : 104 réussis, 0 échec (`cd bridge && npm test`) — 2 nouveaux tests (parité Dart des types et alias, fenêtre générée).
- Rendu des fenêtres (info, confirmation, saisie, avertissement, erreur, succès) contrôlé dans Chromium avec la feuille de style du Studio.

## Limites connues
- **Le code Dart n'a pas été compilé ni exécuté** : aucun SDK Dart/Flutter n'était disponible. Il suit la logique TypeScript testée et passe les vérifications structurelles et de parité du Bridge, mais doit être compilé (`flutter analyze`) et essayé sur une machine avec Flutter avant diffusion.
- Une seule commande après `alors` / `sinon` (utilisez une fonction pour en enchaîner plusieurs) ; pas de commande de contrôle ni de second `sinon` dans une branche.
- `tsc --noEmit` signale seulement les deux erreurs d'import CSS de `main.ts` qui existaient déjà.
- `check-consistency.mjs` signale toujours les 7 incohérences de numéros de version déjà présentes dans l'archive (VERSION.txt, README…) ; elles n'ont pas été modifiées.
- Le langage `.bk` du compilateur (`afficher le message`) n'est pas concerné : seule la commande `message` du code des composants a changé.
