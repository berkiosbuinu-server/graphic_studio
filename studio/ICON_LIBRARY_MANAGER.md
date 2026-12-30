# Gestionnaire de bibliothèques d'icônes — première étape

Cette étape ajoute le contrat de catalogue, la logique d'installation indépendante du compilateur, une interface dans le panneau des propriétés d'icône et une persistance IndexedDB pour le Studio web.

## Fichiers

- `src/model/icon-catalog.ts` : format du catalogue distant et validations strictes.
- `src/model/icon-library-manager.ts` : découverte, téléchargement, vérification optionnelle SHA-256, installation, mise à jour et désinstallation.
- `src/model/icon-library-store.ts` : stockage IndexedDB persistant des manifestes et des fichiers téléchargés.
- `src/main.ts` : fenêtre « Bibliothèques d’icônes » avec exploration du catalogue, installation, mise à jour et désinstallation.
- `src/model/icon-types.ts` et `src/model/icon-registry.ts` : contrat des icônes déjà ajouté.

## Format du catalogue

Le catalogue publié doit être un JSON HTTPS de la forme :

```json
{
  "schemaVersion": 1,
  "generatedAt": "2026-10-29T00:00:00Z",
  "libraries": [
    {
      "id": "org.berkios.icons.exemple",
      "name": "Exemple",
      "version": "1.0.0",
      "type": "icon-library",
      "format": "font",
      "fontFamily": "BerkiosExampleIcons",
      "license": "MIT",
      "description": "Collection d'exemple",
      "downloadUrl": "https://cdn.example.org/exemple/1.0.0/",
      "assets": [
        {
          "path": "fonts/icons.woff2",
          "url": "https://cdn.example.org/exemple/1.0.0/icons.woff2",
          "sha256": "REMPLACER_PAR_64_CARACTERES_HEXADECIMAUX",
          "sizeBytes": 12345
        }
      ]
    }
  ]
}
```

Les valeurs de domaine, de hash et de taille ci-dessus sont des exemples, pas des ressources publiées. Une entrée réelle doit utiliser le hash SHA-256 et la taille réels.

## Utilisation dans le code

```ts
const manager = new IconLibraryManager(store);
const catalog = await manager.fetchCatalog("https://dev.berkios.online/api/icon-libraries/catalog.json");
await manager.install(catalog.libraries[0]);
```

`store` implémente `IconLibraryStore`. Le Studio web utilise `IndexedDbIconLibraryStore` : les bibliothèques et leurs fichiers sont conservés après fermeture du navigateur. `MemoryIconLibraryStore` reste disponible pour les tests. Le stockage natif de l’application desktop devra recevoir un adaptateur dédié si elle n’utilise pas le navigateur.

## Sécurité et limites actuelles

- Les catalogues et ressources distants doivent être servis en HTTPS.
- Les chemins relatifs sont contrôlés pour éviter `..`, les chemins absolus et les séparateurs Windows.
- Les tailles et les SHA-256 sont vérifiés lorsqu'ils sont déclarés.
- Une installation ne remplace la version installée qu'après le téléchargement réussi de toutes les ressources.
- Les téléchargements doivent provenir d'un catalogue de confiance ; les licences doivent être vérifiées avant publication.
- Le catalogue doit encore être publié et configuré : le gestionnaire ne suppose pas d’URL de catalogue inventée.
- Cette étape télécharge et stocke les assets, mais ne convertit pas encore automatiquement chaque manifeste en icônes visibles dans la palette de sélection. La connexion du registre au rendu et l’intégration des polices téléchargées constituent l’étape suivante.

## Déclarer les icônes visibles dans le Studio

Pour qu'une bibliothèque installée apparaisse dans le sélecteur, ajoutez un asset nommé `icons.json` à la liste `assets`. Exemple pour une collection SVG :

```json
{
  "icons": [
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

Le chemin de chaque `asset` doit correspondre exactement à un fichier de la liste `assets` du catalogue. Pour les polices à ligatures, déclarez `fontFamily` dans le manifeste et utilisez `glyphName` dans `icons.json`, par exemple `{"name":"home","label":"Accueil","category":"Navigation","family":"custom","glyphName":"home"}`. Le fichier de police (`.woff`, `.woff2`, `.ttf` ou `.otf`) doit lui aussi être déclaré dans `assets`. Pour une icône SVG, `asset` doit pointer vers un asset `.svg` téléchargé. Les nouvelles icônes apparaissent dans le sélecteur après installation et peuvent être recherchées, sélectionnées et conservées dans le projet.

Les polices sont chargées depuis des URL blob locales pendant la session Studio ; les fichiers restent en IndexedDB et les URL sont recréées au démarrage. La génération d'applications autonomes doit encore copier les ressources utilisées dans le paquet de sortie : cette étape ne doit pas être considérée comme achevée par la seule installation dans le Studio.


## Source centrale Berkios Icons

Voir `CENTRAL_ICON_CATALOG_INTEGRATION.md` pour synchroniser le catalogue Material/Cupertino vérifié et installer les polices versionnées du dépôt central.
