# BERKIOS GRAPHIC v0.7.123 — Messages typés dans le langage `.bk`

Construit sur la v0.7.122 : les types de message de la v0.7.116 (`message.info`, `message.confirmer`…) existent maintenant aussi dans l'action de bouton `afficher le message` du langage `.bk`.

## Ajouts
- **Types** : `information`, `succès`, `avertissement`, `erreur`, `confirmation` (Oui / Non), `saisie` (texte) ; **affichage** `modal` (fenêtre) ou `bandeau`.
- **Options** après le texte : `titre "…"`, `boutons "OK" ["Annuler"]`, `danger`, `dans composant` (saisie).
- **Conditions** : lignes indentées `oui : action` et `non : action` sous une confirmation ou une saisie (Oui / saisie validée, Non / annulée). Un message en fenêtre simple n'a pas de branches.
- Disponible en **français, anglais, espagnol et swahili** (12 mots-clés ajoutés à chaque lexique, 5 messages d'erreur : `E_MESSAGE_TWICE`, `E_MESSAGE_BANNER`, `E_MESSAGE_BRANCH`, `E_MESSAGE_INTO`, `E_MESSAGE_NESTED`). `berkios traduire` convertit les nouvelles lignes dans les quatre langues.
- **Projet** : `buttonAction` accepte `messageKind` (`info|success|warning|error|confirm|ask`), `messageDisplay` (`modal|toast`), `messageTitle`, `okLabel`, `cancelLabel`, `danger`, `onYes`, `onNo` (une branche contient une seule action, sans branche imbriquée) ; `responseTargetWidgetId` reçoit la saisie.
- **Aperçu navigateur du compilateur** (`web/berkios-web.mjs`) : bandeaux colorés, fenêtre accessible (Échap, clic à côté = Non, focus restitué), textes Oui / Non / Valider en fr, en, es.
- **Studio** : exécution des boutons (fenêtre typée, branches, saisie vers un composant) et trois champs dans les propriétés du bouton « Afficher un message » (type, affichage, titre).
- **Flutter généré** : `case 'message'` exécute fenêtre / bandeau, saisie et branches `onYes` / `onNo` (réutilise `messageDialog`).
- Exemples `compiler/examples/messages.fr.bk` et `messages.en.bk` (aussi dans le terrain de jeu web), leçon `formation/09-messages-et-dialogues.md` complétée.

## Compatibilité
- `afficher le message "texte"` est **inchangé** (bandeau d'information) ; les projets existants sont chargés tels quels.
- Mot-clé `dans` des messages de saisie : nouveau mot `M_INTO` (en espagnol `hacia` / `dentro de`, car `en` est un mot vide dans cette langue).

## Vérification
- Compilateur : 107 tests réussis (5 nouveaux : types, traduction fr/en/es/sw, erreurs, forme sur deux lignes, exemples). Studio : 606 (2 nouveaux). Bridge : 116 (1 nouveau). `tsc --noEmit` : seules les 2 erreurs d'import CSS déjà connues.
- Aperçu web exécuté dans Chromium : fenêtre modale, confirmation (Garder / Supprimer en rouge), Échap = « non », bandeau de succès, saisie.

## Limites connues
- **Le Dart généré n'a pas été compilé** (pas de SDK Flutter ici) ; il passe les contrôles structurels du Bridge. À vérifier avec `flutter analyze`.
- Le chemin Studio (`executeButtonAction`) n'est pas couvert par un test automatique (il dépend du DOM) ; la logique équivalente est testée dans l'aperçu web et dans le modèle de projet.
- Une branche `oui` / `non` contient une seule action ; pas de nouvelle confirmation dans une branche.
