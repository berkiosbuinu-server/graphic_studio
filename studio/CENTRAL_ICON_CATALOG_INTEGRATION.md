# Intégration du catalogue central Berkios Icons

Le Studio utilise exclusivement le dépôt `berkiosbuinu-server/berkios_icons` comme source des icônes.

## Source de vérité

- `manifest/icons.json` : catalogue des icônes Berkios et leurs métadonnées.
- `manifest/libraries.json` : définition des familles et noms de polices.
- `fonts/material/MaterialSymbolsOutlined.codepoints` : correspondances Material réelles.
- `fonts/cupertino/CupertinoIcons.codepoints` : correspondances Cupertino réelles.
- Les fichiers de polices, licences et checksums correspondants sont versionnés dans le dépôt central.

Aucun catalogue brut provenant d'un framework externe n'est intégré ni utilisé par le Studio.

## Synchronisation

Depuis `studio` :

```powershell
npm run icons:sync-central
```

Cette commande télécharge les manifestes et tables de correspondance du dépôt central, valide les fichiers puis régénère `src/model/berkios-icon-catalog.ts`.

Les entrées Material et Cupertino ne sont ajoutées que si leur nom et leur codepoint figurent dans le mapping de la police exacte. Aucune valeur de catalogue interne n'est convertie en Unicode.

## Contrôles

```powershell
npm run typecheck
npm run test:icons
```

Le sélecteur n'affiche que les entrées dont le rendu est vérifié. Le registre conserve les métadonnées de la source centrale.
