# Registre commun BERKIOS — intégration v0.7.107

## Contrat
Le compilateur expose `berkios-package/1`. Le Bridge offre désormais deux routes POST authentifiées par son jeton local :
- `/api/packages/registry` : lit les manifestes JSON installés dans `libraries-repo` et `~/.berkios/packages`, ou dans les chemins séparés par `os.path.delimiter` indiqués par `BERKIOS_PACKAGE_REGISTRY_PATHS`.
- `/api/packages/resolve` : accepte `{ "packages": ["id"], "target": "web" }` et retourne un verrou `berkios-lock/1`.

Le Studio dispose du modèle `package-registry.ts` pour valider la réponse et projeter les composants déclaratifs dans son catalogue. Cette projection est volontairement isolée du catalogue historique : les composants externes ne deviennent pas automatiquement générables tant qu'un adaptateur de rendu n'est pas fourni pour la cible. Aucun manifeste n'est exécuté.

## Vérifications
Exécuter `npm test` dans `compiler`, `bridge` et `studio`, puis `npm run build` dans `studio`. Les routes Bridge nécessitent `Authorization: Bearer <jeton Bridge>` et utilisent le contrôle de compte commun déjà appliqué aux requêtes POST.

## Limites explicites
- Le registre lit les manifestes locaux; la synchronisation du registre distant et la publication signée restent à réaliser.
- La résolution des dépendances est connectée au Bridge, mais la génération doit encore vérifier la présence d'un adaptateur pour chaque composant demandé.
- Les composants du catalogue natif restent inchangés si aucun paquet externe n'est chargé.
