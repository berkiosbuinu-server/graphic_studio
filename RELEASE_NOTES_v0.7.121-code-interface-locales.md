# BERKIOS GRAPHIC v0.7.121 — Code d'interface, variables locales et affectation

## Ajouts
- **Code de l'interface** : clic droit sur le fond de l'interface > **« Écrire du code de l'interface… »**. Ce code définit les **variables globales** de l'interface et des **fonctions partagées** par tous ses composants. Il s'enregistre dans le projet (`interfaces[].script`), est copié avec l'interface et transmis à l'application Flutter générée.
- Il s'exécute **à chaque affichage de l'interface**, avant les « quand chargement » des composants. Les lignes sans en-tête (`$total = 0`) sont des initialisations ; `quand chargement` est aussi accepté. Clics, touches et minuteries sont refusés à ce niveau (ils restent dans les composants).
- Un composant peut **redéfinir** une fonction de l'interface sans modifier celle-ci. Si le code de l'interface contient une erreur, les composants l'indiquent (« Code de l'interface, ligne N : … »).
- **Variables locales** : les paramètres d'une fonction sont désormais locaux, et `local nom [valeur]` en déclare d'autres. À la fin de l'appel, les valeurs que l'appelant avait dans ces variables sont **restaurées**.
- **Affectation directe** : `$x = 5`, `$y = $x`, `$nom = "Marie {$x}"` et, avec une fonction, `$z = total 12 3` (ou `$z = appeler total 12 3`). La valeur renvoyée par `renvoyer` est copiée dans la cible ; `$resultat` est vidé avant l'appel.
- Éditeur : le bouton « Vérifier » contrôle le code d'interface avec ses propres règles ; un modèle de départ est proposé.
- Nouvel exemple : `examples/code-composants/15-code-interface-variables-globales.berkios.json`.

## Syntaxe
```text
# code de l'interface
$taux = 16
$cent = 100

fonction ttc montant
  local part
  calculer "$part" "$montant" * "$taux"
  calculer "$part" "$part" / "$cent"
  calculer "$resultat" "$montant" + "$part"
  renvoyer "{$resultat}"

# code d'un bouton
quand clic
  $net = ttc 50
  set "Total" "{$net}"
```

## Règles
- Les variables `$nom` non locales restent **globales à tout le projet** (mémoire temporaire de l'aperçu / de l'application) ; l'interface les initialise, elle ne les isole pas.
- `x = mot` affecte le texte « mot » ; si `mot` est le nom d'une fonction déclarée, la fonction est appelée. Mettez le texte entre guillemets pour éviter cette ambiguïté.
- L'affectation n'accepte pas de calcul (`$x = $a + $b`) : utilisez `calculer`.
- Un seul appel de fonction par ligne d'affectation ; la récursion reste refusée.
- `local` ne s'utilise que dans une fonction.
- Si le code de l'interface fait des requêtes asynchrones, les « quand chargement » des composants attendent sa fin (Studio) ; l'application Flutter fait de même.

## Vérification
- Tests Studio : 593 réussis, 0 échec (`cd studio && npm test`) — nouveaux tests dans `component-script.test.ts` et `interface-code.test.ts`.
- Tests Bridge : 113 réussis, 0 échec (`cd bridge && npm test`). Le test de parité attend maintenant 146 commandes (33 historiques + 113 nouvelles : ajout de `local`). Tables d'alias Dart régénérées.
- `tsc --noEmit` : seules les deux erreurs d'import CSS de `main.ts` (déjà présentes) subsistent.

## Limites connues
- **Le code Dart n'a pas été compilé ni exécuté** (pas de SDK Dart/Flutter disponible) ; il suit le TypeScript testé et passe les vérifications structurelles du Bridge. À compiler et essayer avant diffusion.
- L'interface rendue dans une zone de contenu d'un shell de navigation utilise le code de l'interface **active** au moment de l'exécution ; vérifiez ce cas sur un projet à navigation.
- Le menu clic droit et l'éditeur n'ont pas été essayés dans un navigateur : seuls leurs effets sur le modèle et le moteur sont couverts par des tests.
- `VERSION.txt` et les numéros de version des fichiers n'ont pas été modifiés (l'archive d'origine en contient déjà de discordants).
