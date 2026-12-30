# BERKIOS GRAPHIC v0.7.100 — bibliothèques imbriquées et fichiers sur disque

## Modifications

- Les macros de bibliothèque peuvent maintenant être utilisées après `si … alors` et dans `repeter`, `pendant-que` et `pour-chaque` dans le moteur TypeScript du Studio.
- Le runtime Dart/Flutter suit le même chemin d'exécution pour les commandes imbriquées de bibliothèque.
- Ajout de la suppression récursive de dossiers virtuels (`dossier-supprimer`) et des commandes de bibliothèque `fichier-lire-disque`, `fichier-ecrire-disque`, `dossier-lister-disque`, `dossier-creer-disque` et `dossier-supprimer-disque`.
- Ajout d'un espace de travail réel, dédié à l'application, dans les versions de bureau Electron/Tauri et dans les applications Flutter générées.
- Les opérations limitent les chemins au répertoire de travail, rejettent les chemins absolus et `..`, vérifient les liens symboliques et plafonnent la lecture/écriture à 10 Mio.
- `dossier-supprimer` supprime récursivement le dossier virtuel et son contenu, avec des limites de profondeur et d'éléments. `dossier-supprimer-disque` fait de même dans le répertoire de travail natif, mais refuse la racine.
- `fichier-lire` et `fichier-ecrire` restent virtuelles ; les commandes `*-disque` sont séparées et accèdent uniquement au répertoire de travail natif.

## Vérifications

- Tests Studio : exécuter `cd studio && npm test`.
- Vérification TypeScript : `cd studio && tsc --noEmit`.
- Tests Bridge : exécuter `cd bridge && npm test`.
- Génération des alias Dart : `node --experimental-strip-types scripts/generate-dart-script-tables.mjs --check`.
- Le build natif Tauri/Flutter doit être vérifié sur une machine disposant de Cargo, Flutter et des dépendances natives. Ces outils n'étaient pas tous disponibles dans l'environnement de préparation.
