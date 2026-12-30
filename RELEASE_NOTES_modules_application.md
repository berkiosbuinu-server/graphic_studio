# Modules d'application et CetteApplication (sans changement de version)

- Compilateur : `src/app-modules.mjs` (hôte : ordre de démarrage, cycle de vie, événements, tâches périodiques, erreurs → `surErreur`, cibles client/serveur) ; manifeste : `application`, `target`, `events`, `tasks` ; `publique` / `privée` sur les fonctions Core.
- Correctifs Core : affectations dans les blocs `si` / `pour` / `essayer` conservées ; `retourner` dans `essayer`.
- Exemple `examples/application/offline-first` (5 modules + CetteApplication, démo exécutable).
- Tests : +24 (214 au total). Voir `docs/modules-application.md`.
- Studio : panneau MODULES, éditeur et vérification Core des modules et de CetteApplication, réglages (cible, dépendances, événements, tâches), persistance dans le projet (`appModules`, `application`), explorateur de projet réel.
- Aperçu : les modules démarrent avec l'Aperçu ; nouvelle action d'événement « Appeler une fonction de module » (`module.fonction`, fonctions publiques seulement). Tests Studio : +3.
- `host.callAsync` : appels de modules avec commandes de plateforme asynchrones (rejeu déterministe) ; utilisé par l'action « Appeler une fonction de module ». Tests : +2 compilateur (216), +1 Studio.
- Export « Dossier .zip » (format 2.1, écrivain ZIP intégré sans dépendance) : `interfaces/`, `modules/`, `CetteApplication.bk`, directement lisible par le compilateur. Tests : +3.
- Import « Ouvrir dossier .zip » (lecteur ZIP intégré, limites et contrôles de sécurité). Tests : +3.
- Renommage : « module » (= écran) devient « interface » dans le dossier de projet (format 2.1 : `interfaces/*.interface.json`, `modules/*.bk`, `CetteApplication.bk`) ; format 2.0 toujours lisible ; anciens noms gardés comme alias dépréciés.
- Tests Studio : +12 (1247, mêmes 11 échecs préexistants qu'avant). Typage : aucune nouvelle erreur `tsc`.
- Reste à faire : démarrage, événements et tâches avec commandes asynchrones (seuls les appels `callAsync` les acceptent).
- Flutter : le Bridge embarque les modules (paquet JSON vérifié par le compilateur) et copie `berkios_app_host.dart` (hôte Dart pur) ; action `module-call` ; constructions non prises en charge refusées à la génération. **Dart écrit sans SDK : non compilé, non exécuté.** À lancer : `dart test test/app_host_test.dart` dans `bridge/runtime/dart_tests` (vecteurs de référence JS). Tests JS : +3 compilateur (219), +3 Bridge génération, +2 vecteurs.
