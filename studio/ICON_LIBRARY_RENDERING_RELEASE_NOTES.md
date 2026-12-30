# Bibliothèques d’icônes installées — rendu dans le Studio

Cette étape relie les bibliothèques installées au sélecteur d’icônes et au rendu des composants.

- Le Studio recharge les bibliothèques conservées dans IndexedDB au démarrage.
- Les icônes déclarées dans un asset `icons.json` sont ajoutées à la recherche et à la palette après installation.
- Les assets SVG sont rendus depuis des URL blob locales.
- Les polices `.woff`, `.woff2`, `.ttf` et `.otf` déclarées dans le manifeste sont chargées localement pour les icônes utilisant `glyphName`.
- Une icône choisie dans une bibliothèque installée est enregistrée dans le projet sous la forme `bg:library:<id>/<nom>`.
- Une mise à jour recrée les URL blob afin de charger les nouveaux octets, même si les chemins des fichiers restent identiques.

## Format minimal de `icons.json`

```json
{
  "icons": [
    {
      "name": "home",
      "label": "Accueil",
      "category": "Navigation",
      "family": "custom",
      "glyphName": "home"
    },
    {
      "name": "berkios-mark",
      "label": "Logo BERKIOS",
      "category": "Identité",
      "family": "custom",
      "asset": "icons/berkios-mark.svg"
    }
  ]
}
```

Le fichier `icons.json`, les SVG et les polices doivent tous être référencés dans `assets` du catalogue. Pour les polices, `fontFamily` doit correspondre au nom de famille défini dans le manifeste. Le Studio charge les fichiers installés localement ; l’incorporation automatique des ressources dans les paquets d’applications générées reste une étape distincte.

## Tests

- `tests/icon.test.ts` : 12/12 réussis.
- Suite complète : 889/892 réussis. Les trois échecs restants sont dans `tests/module-contracts.test.ts` (contrats d’interface), sans lien avec les icônes.
- `npm run typecheck` bloque sur des erreurs existantes dans `src/model/module-contracts.ts` et `src/model/project-folder.ts`.
