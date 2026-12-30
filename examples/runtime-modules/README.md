# Exemple : runtime modulaire BERKIOS

Exécuter depuis la racine du dépôt :

```sh
node examples/runtime-modules/main.mjs
```

Cet exemple montre deux modules indépendants : un service de session et un écran d'accueil qui dépend de ce service. Le renderer console représente l'adaptateur qui sera remplacé par le renderer Web ou Desktop.

## Connexion aux vraies interfaces Web

`web-app.mjs` montre comment relier les modules aux pages déclarées dans un projet compilé `.berkios.json`. Le projet doit contenir les identifiants `page_accueil` et `page_parametres` (ou adapter les deux `interfaceId`). Dans une page Web, charger le projet JSON puis appeler `startBerkiosExample(project, document.querySelector('#app'))`. La fonction renvoie une promesse qui résout l'application montée ; la navigation se fait avec `app.openScreen('parametres')`.
