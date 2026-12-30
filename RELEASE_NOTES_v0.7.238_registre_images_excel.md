# v0.7.238 — Registre des images et reconstruction des groupes Excel

## Améliorations
- Création de `excelMediaRegistry`, registre central des médias du classeur, dédupliqués par empreinte SHA-256.
- Chaque dessin conserve une référence `assetId` vers la ressource réutilisable.
- Les groupes Excel sont importés comme objets graphiques composés, sans abandonner leurs images membres.
- Suppression des plafonds artificiels de 420 × 100 px sur les dimensions des dessins.
- Utilisation des dimensions OOXML exactes (`a:ext` en EMU) lorsqu'elles sont disponibles.
- Conservation des métadonnées de groupe, du nom du dessin, de la macro associée et de la partie média source.

## Sécurité
- Les macros restent inactives et nécessitent une validation explicite avant toute activation.
- Les médias sont des données locales du projet ; aucune ressource externe n'est téléchargée à l'exécution.

## Compatibilité
- Les widgets conservent `imageData` pour la compatibilité avec les versions du Studio qui ne savent pas encore résoudre `assetId`.
- Le registre fournit la source canonique dédupliquée pour les prochaines évolutions du runtime.
