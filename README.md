> **v0.7.310 :** nouvelle édition commerciale **BERKIOS GRAPHIC STUDIO 2026** livrée en Desktop Tauri ; offres annuelles Free, Starter, Pro et Premium harmonisées ; droits de build, Mode Excel et création de sites vérifiés par le Bridge en production. Voir `RELEASE_NOTES_v0.7.310_annual_desktop.md`.

# BERKIOS GRAPHIC — v0.7.310

> **v0.7.305 :** un seul numéro de version pour le Studio et le projet (pied du Studio, `studio/package.json`, Bridge, README, manifeste Office : `node scripts/sync-version.mjs` les réaligne et `check-consistency.mjs` le vérifie) ; nouvel onglet **Aide** du ruban qui affiche la documentation `https://docs.berkios.online` dans le Studio ; accueil façon Android Studio, pied du Studio et onglet Design. Voir `RELEASE_NOTES_v0.7.305_accueil_style_android_studio.md`.

> **v0.7.283 :** 100 nouvelles commandes BERKIOS CODE réparties en dix catégories métier et dix exemples importables dans `examples/domaines-metier/`. Catalogue de formation mis à jour à 379 commandes. Voir `RELEASE_NOTES_v0.7.283_100_commandes_domaines_metier.md`.

> **v0.7.281 :** ajout de l’émulateur mobile LAN : aperçu sur Android et iPhone par QR Code, sessions locales multi-appareils et rechargement automatique après sauvegarde du projet. Voir `RELEASE_NOTES_v0.7.281.md`.

> **v0.7.277 :** BERKIOS Excel Cloud Intelligence Engine — analyse Excel v2, détection prudente des en-têtes et clés, inventaire des dépendances de formules, signalement des noms `#REF!`, types PostgreSQL plus sûrs et blocage des mots de passe bruts à l’importation. Tests Cloud : 22 réussis, 9 tests PostgreSQL ignorés faute de serveur de test. Voir `RELEASE_NOTES_v0.7.277_excel_cloud_intelligence.md`.

> **v0.7.274 :** BERKIOS Excel Cloud Engine — génération contrôlée des schémas PostgreSQL, dépôt CRUD versionné et routes API sécurisées pour préparer les classeurs Excel collaboratifs. Provisionnement réel et import des données restent à valider dans les phases suivantes. Voir `RELEASE_NOTES_v0.7.274_excel_cloud_engine_phase2.md`.

> **v0.7.245 :** le VBA importé d'un classeur Excel est traduit en BERKIOS CODE et attaché à chaque composant et à chaque interface (boutons, formulaires, ouverture/fermeture du classeur) ; 27 nouvelles commandes « Classeur Excel » couvrent les instructions VBA sans équivalent (Range, ListObject, Sheets, Application…). Voir `RELEASE_NOTES_v0.7.245_vba-vers-code-composants.md`.

> **v0.7.237 :** traduction VBA renforcée : continuations de ligne, instructions séparées par `:`, commentaires inline, boucles `For Each` et tableaux. Les instructions complexes restent conservées et signalées pour validation ; aucune macro n’est exécutée automatiquement. Voir `RELEASE_NOTES_v0.7.237_traduction_vba.md`.

> **v0.7.184 → v0.7.193 :** commandes UI avancées, appareil et capteurs, bibliothèque Passo (PBKDF2), sécurité applicative avancée, jetons de design et panneau de thème, composants composites, copier/coller de style. Détail version par version dans `CHANGELOG.md`.

> **v0.7.102 :** ajout du composant natif `État du réseau` pour les applications Flutter, avec détection des types de connexion et suivi des changements. Voir `docs/COMPOSANT_RESEAU_NATIF.md`.

> **v0.7.101 :** accès contrôlé aux fichiers hors workspace après autorisation explicite d’un dossier, support des chemins absolus autorisés dans le runtime Flutter généré et lecture de liens HTTP/HTTPS publics. Bibliothèque `fichiers` 1.3.0. Voir `docs/ACCES_FICHIERS_EXTERNES.md`.

> **v0.7.100 :** le runtime Dart des applications générées décode maintenant `\n`, `\r` et `\t` dans les textes comme le Studio (avant : la lettre `n`) ; `stocker` / `lire` / `oublier` de l'aperçu sont **séparés par projet** ; bibliothèque `fichiers` 1.1.0 (`fichier-ajouter-ligne`). Voir `RELEASE_NOTES_v0.7.100-echappements-dart-et-apercu-par-projet.md`.

> **v0.7.100 — Bibliothèques et fichiers :** les macros de bibliothèque fonctionnent après les conditions et dans les boucles ; bibliothèque `fichiers` 1.2.0 : suppression récursive virtuelle et opérations sur disque confinées. Voir `RELEASE_NOTES_v0.7.100-fichiers-boucles.md`.

> **v0.7.80 :** nouvelle bibliothèque **`datetime`** (13 commandes : date et heure, jours restants, dates relatives, formats courts, durées `HH:MM:SS`, chronomètre ; fr/en/es/sw) et exemple « Échéances et chronomètre ». Dépôt `berkios-code` : publier la release `v1.1.0`. Voir `RELEASE_NOTES_v0.7.80-bibliotheque-datetime.md` et `libraries-repo/docs/datetime.md`.

> **v0.7.79 :** **bibliothèques BERKIOS CODE** (extensions `.bkl`) installables depuis le Studio (Code → Bibliothèques), catalogue publié dans les releases GitHub `berkiosbuinu-server/berkios-code` ; **logo BERKIOS** appliqué par défaut à l’application générée (v0.7.78). Voir `RELEASE_NOTES_v0.7.79-bibliotheques.md`, `docs/LIBRARIES.md` et `docs/PUBLIER_SUR_GITHUB.md`.

> **v0.7.71 :** moteur **responsive** — ancrages par composant (gauche/droite/haut/bas), modes de disposition flex et grille réglables dans le Studio, points de rupture mobile/tablette appliqués, sélecteur d’appareil dans l’Aperçu et même logique dans l’application Flutter générée. Voir `RELEASE_NOTES_v0.7.71-responsive.md`.

> **v0.7.61 :** le bouton « Vérifier » du code projet appelle désormais le compilateur BERKIOS CODE via le Bridge ; ajout de `/api/compile` pour compiler `.bk` et valider les types de BERKIOS Core (`.bks`), avec diagnostics de ligne/colonne. Dix exemples de scripts de composants sont fournis. Voir `RELEASE_NOTES_v0.7.61-code-bridge.md`.

> **v0.7.1 :** actions de fichiers pour les boutons : lecture d’un fichier texte local vers un composant cible et export des valeurs de formulaire en JSON UTF-8. Voir `CHANGELOG.md`. Ces actions s’exécutent dans le mode Aperçu du Studio.

> **v0.7.0 :** nouveau moteur **Berkios Engine** (Windows) en plus de Flutter : il assemble l’application sans compilation à partir du lecteur BERKIOS. Les boutons *Windows · EXE*, *Android · APK* et *Android · AAB* ouvrent désormais une fenêtre pour choisir le moteur et le **dossier de sortie** (sélecteur natif ouvert par le Bridge). Voir `RELEASE_NOTES_v0.7.0.md` et `bridge/engines/README.md`.

> **v0.6.70 :** la langue de syntaxe de BERKIOS Core (`fr`, `en`, `es`, `sw`) est enregistrée dans les propriétés du projet, distincte de la langue de l’interface. La commande `berkios core fichier.bks --project projet.berkios.json` applique ce choix. Voir `RELEASE_NOTES_v0.6.70.md`.

> **v0.5.65 :** le générateur Flutter n’a plus de chemin spécialisé « stock » : tous les types d’application passent par le même runtime (modèles de données avec données initiales `seed`, tableaux liés, actions SQLite). Correction du CLI BERKIOS CODE (messages d’erreur avec noms vides), d’un `join('\n')` invalide dans le Dart généré et alignement de toutes les versions. Voir `RELEASE_NOTES_v0.5.65.md`.

> **v0.5.60 :** glisser-déposer des composants vers le canevas avec placement au point de dépôt. Voir `RELEASE_NOTES_v0.5.60.md`.

> **v0.5.51 :** tableaux configurables : colonnes explicites, recherche et tri des lignes dans le runtime Flutter généré. Voir `RELEASE_NOTES_v0.5.51.md`.

> **v0.5.32 :** version de **fiabilisation** (aucune fonctionnalité nouvelle) : correction de la version d’application toujours remplacée par « 1.0.0 », nettoyage du catalogue, limites d’édition alignées, documentation remise d’aplomb, intégration continue et script de cohérence. Voir `RELEASE_NOTES_v0.5.32.md`.

> **v0.5.31 :** BERKIOS CODE crée aussi des **applications en ligne de commande** : `berkios nouveau outil.bk --type commande`, puis `berkios lancer outil.bk` ou `berkios exporter outil.bk`. Voir `compiler/README.md`.

> **v0.5.30 :** ajout du compilateur **BERKIOS CODE** (`compiler/`), langage déclaratif multilingue fr/en. Essai rapide : `cd compiler`, `npm link`, `berkios --lg --fr`, `berkios nouveau main.bk`. Voir `compiler/README.md`.

> **v0.5.27 :** première version du runtime Flutter BERKIOS multi-interface, prise en charge initiale des actions de navigation et de formulaires, icônes PNG/ICO Windows et génération d’installateurs avec Inno Setup 7.

> **Correctif v0.5.22 :** la compilation Windows est activée par défaut lorsque le Studio la demande. Vérifiez que `flutter --version` fonctionne et que Visual Studio dispose de la charge de travail « Développement Desktop en C++ ». Pour désactiver volontairement les builds, définissez `BERKIOS_ENABLE_FLUTTER_BUILD=0`.

# BERKIOS GRAPHIC 2026 — v0.7.306 « Code des composants, bibliothèques et compilation Bridge »

## Configurer Inno Setup 7 sous Windows

Depuis PowerShell, à la racine du projet :

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\configure-inno-setup.ps1
where.exe ISCC
```

Le script vérifie `C:\Program Files\Inno Setup 7\ISCC.exe`, ajoute le dossier au `PATH` utilisateur et enregistre `BERKIOS_ISCC_PATH` pour les prochaines sessions. Fermez puis rouvrez les autres terminaux après l’exécution.



BERKIOS GRAPHIC est un studio de conception visuelle dont le Bridge local génère des applications Flutter. Depuis la v0.5.27, le runtime Flutter initial charge toutes les interfaces déclarées dans le modèle de projet, rend les widgets positionnés et exécute plusieurs actions configurées.

> **État réel du prototype :** le Studio tourne encore dans un navigateur et conserve sa bibliothèque locale. La fidélité du rendu Flutter n’est pas encore pixel-parfaite ; les actions Excel nécessitent une intégration native dédiée, les icônes Windows autres que PNG/ICO demandent une conversion, et la compilation réelle du runtime doit être validée sous Windows avec Flutter et Inno Setup.

## Nouveautés v0.5.15

- **Liaison formulaire → API** : les champs `input` et `checkbox` visibles sont disponibles comme `{{nom_interne}}` dans les URL et les corps JSON d’une action API. Pour le corps JSON, placez les variables dans une chaîne JSON, par exemple `{"name":"{{client_name}}"}`. Les requêtes POST/PUT/PATCH valident les champs avant l’envoi.
- **Réponse JSON → tableau** : configurez la cible de réponse sur un composant Tableau ; les tableaux JSON et les enveloppes usuelles (`data`, `items`, `results`, etc.) sont affichés en colonnes. Les données restent en mémoire dans l’aperçu.
- Tests supplémentaires pour les modèles, l’échappement JSON et l’encodage des paramètres d’URL.

## Nouveautés v0.5.14

- **Action API REST** pour les boutons : méthodes GET, POST, PUT, PATCH et DELETE, URL, corps JSON et affichage de la réponse dans un label ou un tableau. Le test dépend d’Internet, de CORS et du serveur distant. Utilisez HTTPS ; ne stockez jamais de secrets dans les projets.
- **Cinq exemples importables** : dashboard commercial, gestion de stock, gestion des clients, interface de ventes Excel et banc de test API REST.
- **Index de la bibliothèque** dans `examples/INDEX.md`, avec objectifs, mode, étapes de test et limites.
- Les exemples sans connexion externe contiennent des données fictives. Les formulaires stock/clients ne sauvegardent pas encore dans une base de données.

## Nouveautés v0.5

- **Action « Ouvrir une interface »** sur les boutons, avec trois types d'interface : page, **fenêtre modale** et **panneau latéral**.
- **Icône de l'application** importable (PNG, ICO, JPG, GIF, WebP, BMP, SVG) dans l'onglet Projet.
- **Interfaces multiples** : un projet peut contenir plusieurs formulaires (Insertion > Nouvelle interface) ; la rubrique **Interfaces** de la barre latérale permet de basculer, renommer, dupliquer et supprimer.
- **Mode Application** (Affichage > Mode) : l'interface s'ouvre seule dans une fenêtre modale (Réduire, Agrandir, Fermer), comme une vraie application.
- **Clic droit** sur un composant : dupliquer, supprimer, plans, verrouiller, masquer, grouper…
- **Ruban** (Fichier / Accueil / Insertion / Affichage) ; l'onglet **Fichier** ouvre le backstage (projets, enregistrement, import/export, Excel).
- **Barre latérale repliable** avec le bouton sans texte du coin gauche (Ctrl+B), **redimensionnable** en glissant sa ligne ; la palette **Propriétés** aussi.
- **Palettes** Bibliothèque, Calques et Propriétés masquables depuis l'onglet Affichage ; les propriétés s'ouvrent au clic sur un composant.
- **Menu Options** : regroupe Nouveau, Importer, Mes projets, Enregistrer, Enregistrer sous, Connexion Excel et Exporter.
- **Groupes de composants** : Ctrl/Cmd + clic sur plusieurs calques, puis « Grouper la sélection » ou « Dissocier ». Le nom du groupe est conservé à l’import/export.

## Historique v0.4

- **Mes projets** : ouvrir, exporter ou supprimer les projets enregistrés.
- **Enregistrer** : sauvegarde le projet courant dans la bibliothèque locale et met à jour son entrée si elle existe.
- **Enregistrer sous…** : crée une copie sous un nouveau nom sans remplacer l'entrée d'origine.
- **Importer…** : charge un fichier `.berkios.json`, valide sa structure et accepte la migration des projets de schéma 1.0 ; le projet importé est ajouté à la bibliothèque.
- **Exporter fichier** : crée une copie indépendante `.berkios.json`, à archiver ou transférer.
- **Modèles** : tableau de bord, projet vierge et canevas d'application mobile portrait.
- **Récupération** : sauvegarde automatique du travail dans le navigateur, comme en v0.2.

### Où sont stockés les projets ?

La bibliothèque et la récupération sont stockées dans le `localStorage` du navigateur. Elles sont propres au navigateur, au profil et à l'adresse utilisée ; effacer les données du navigateur peut les supprimer. **Pour une sauvegarde durable ou un transfert, utilisez Exporter fichier.** L'import/export n'envoie pas les données vers un serveur.

## Compilation Windows et installateur `.exe`

Pour compiler une application Windows, installez Flutter stable et Visual Studio Build Tools avec la charge de travail **Développement Desktop en C++**. Pour produire un installateur, installez **Inno Setup 6** sur le poste de développement. Le Bridge recherche `ISCC.exe` dans les emplacements habituels. Si Inno Setup est installé ailleurs, définissez `BERKIOS_ISCC_PATH` avec le chemin complet vers `ISCC.exe`.

Quand le Studio demande un build Windows, le Bridge compile l’application Flutter puis lance Inno Setup en arrière-plan. L’installateur est placé dans `build/installer/` dans le dossier du projet généré. Il inclut récursivement l’exécutable Flutter, les DLL et `data/`, ainsi que les raccourcis et le désinstalleur. Si Inno Setup est absent, la compilation Flutter reste valide et le Bridge signale que l’étape installateur a été ignorée.

Dans un projet déjà généré, `build-installer.bat` recompile puis crée le Setup.exe. Les icônes Material utilisent la police intégrée à Flutter (`uses-material-design: true`) ; les icônes Cupertino utilisent la dépendance `cupertino_icons`. Les identifiants d’icônes choisis dans le catalogue doivent correspondre à des constantes Flutter disponibles pour la famille sélectionnée.

## Démarrer sous Windows

Prérequis : Node.js **22.18 ou plus récent** et un navigateur récent.

1. Décompressez l'archive.
2. Double-cliquez sur `install.bat` (connexion Internet requise pour les dépendances).
3. Lancez `start.bat`.
4. Dans le navigateur, ouvrez **Mes projets** pour sélectionner un modèle ou consulter la bibliothèque.
5. Lancez `test.bat` pour exécuter les tests et la vérification TypeScript ; `build.bat` prépare le build web de production.

Commandes manuelles depuis `studio/` :

```bash
npm install
npm run dev
npm test
npm run typecheck
npm run build
```

## Format des fichiers

Les fichiers `.berkios.json` contiennent un projet au schéma 1.2 : métadonnées, plateformes cibles et une liste d'interfaces (canevas + composants) ; `canvas` et `widgets` de premier niveau reprennent l'interface active. Le parseur continue d'accepter les anciens fichiers au schéma 1.0 et les migre à l'ouverture.

## Feuille de route

| Version | Objectif | État |
|---|---|---|
| v0.2 | Éditeur interactif et paramètres du projet | Livré |
| v0.4 | Gestion des projets, modèles d’interfaces, import/export | Livré |
| v0.4 – v0.5.8 | Connexion Excel : lecture/écriture de cellules, liaisons, validations, soumission de formulaires | Livré ; test sur un vrai classeur Excel requis |
| v0.5 | Barre latérale, menu Options, groupes de composants, interfaces multiples | Livré |
| v0.5.5 – v0.5.15 | Actions des boutons, événements, formulaires, navigation, appels API REST | Livré (aperçu Studio et runtime Flutter généré) |
| v0.5.18 – v0.5.27 | Bridge : génération Flutter, runtime multi-interface, installateur Windows (Inno Setup) | Livré ; compilation à valider sous Windows |
| v0.5.29 | Compilation Android (APK et AAB) | Livré ; signature de production à configurer |
| v0.5.30 – v0.5.31 | BERKIOS CODE (langage `.bk`) : interfaces, modèles, applications en ligne de commande | Livré |
| Éditions Free / Pro / Premium | Contrôle centralisé et licences | Limites de **démonstration** côté Studio ; application côté serveur, paiement et licences à développer |
| Génération native | macOS, Linux, iOS | Non commencé |
| Comportements des 250 composants | Moteurs dédiés (graphiques, caméra, IA, paiement…) | Seuls 6 types de base sont rendus ; le reste est un prototype visuel |

Voir aussi `ROADMAP.md`.

## Limites connues

- **Données :** les projets ne sont pas synchronisés entre appareils ni stockés sur un serveur. Les applications générées gardent leurs données en mémoire ; la persistance SQLite n’est pas branchée. Les modèles de données du langage `.bk` ne sont pas encore exploités à l’exécution.
- **Composants :** la bibliothèque compte 250 entrées, mais seuls six types de base (étiquette, bouton, champ, case à cocher, tableau, panneau) sont rendus ; les autres sont des prototypes visuels sans logique métier. Les tableaux affichent du texte statique (ou, dans l’aperçu du Studio, une réponse d’API).
- **Génération et compilation :** le Bridge génère le code source Flutter et peut compiler Windows (avec installateur Inno Setup) et Android (APK/AAB), mais ces builds n’ont pas été validés dans l’environnement de préparation (Flutter absent). macOS, Linux et iOS ne sont pas pris en charge. Les actions Excel ne fonctionnent pas dans l’application Flutter autonome.
- **Excel :** le complément Office est un squelette de développement (manifeste, icônes et HTTPS à finaliser, non validé dans Excel). La synchronisation automatique et continue n’existe pas ; la lecture/écriture est déclenchée par l’utilisateur ou par une action.
- **Éditions :** v0.7.82 ajoute le backend des comptes, abonnements et licences cash. Le Studio applique l’offre du compte à l’éditeur; le contrôle doit encore être appliqué côté Bridge/Code/Core pour empêcher le contournement par appels directs. Les paiements en ligne ne sont pas activés.
- **Sécurité :** déployer le backend derrière HTTPS et configurer le secret super_admin; vérification d’e-mail/téléphone, récupération de mot de passe, limitation de débit et licences signées hors ligne restent à ajouter. Ne pas exposer le port Node directement à Internet. Le checksum des paquets `.berkios` détecte une corruption accidentelle, pas une modification malveillante. Ne mettez aucun secret dans un projet.
- **Vérification :** `tsc`, `vite build`, `flutter analyze` et l’exécution sous Windows ne sont pas couverts par les tests automatisés de l’archive ; la CI (`.github/workflows/ci.yml`) couvre les tests, la vérification TypeScript et le build du Studio.

## v0.4 — Connexion Excel

- Ouvrir **Connexion Excel** depuis la barre supérieure.
- Indiquer une adresse de cellule/plage (ex. `B2` ou `A1:C10`) et lire la sélection.
- Sélectionner un composant puis utiliser **Écrire le composant sélectionné** pour écrire son texte dans la cellule.
- **Associer la cellule au composant** enregistre une liaison `excelBinding` dans le projet exporté.
- La lecture/écriture réelle nécessite Office.js et le complément exécuté dans Excel. En navigateur autonome, l'interface indique que le classeur n'est pas connecté.

Cette version est un prototype de liaison explicite : les associations sont stockées mais la synchronisation automatique bidirectionnelle des composants est une étape ultérieure.


## v0.5.1 — Bibliothèque de composants
La barre latérale contient désormais 250 entrées réparties en 7 catégories, avec recherche et filtre. Le DatePicker et le TimePicker sont interactifs en mode aperçu. Les composants avancés non encore dotés d'un moteur dédié sont ajoutés en tant que prototypes visuels, et non présentés comme des fonctionnalités métier déjà terminées.


### v0.5.2 — Icônes des composants
La bibliothèque attribue désormais une icône sémantique à chacune des 250 entrées et affiche cette icône dans la liste et le panneau de propriétés. Les icônes améliorent le repérage visuel, mais ne remplacent pas l’implémentation des comportements propres à chaque composant.


## v0.5.3 — Icônes et propriétés visuelles

- Chaque composant ajouté depuis la bibliothèque reçoit son icône de catalogue.
- L’icône s’affiche dans l’aperçu du composant et peut être remplacée par un emoji ou symbole dans le panneau de propriétés. Laisser le champ vide masque l’icône.
- L’icône est conservée dans les fichiers projet exportés/importés. Les projets précédents sans icône restent compatibles.
- Les propriétés de texte, couleurs, dimensions, bordure, alignement et typographie restent modifiables depuis l’inspecteur.

**Limite :** la personnalisation d’icône est fonctionnelle, mais elle n’implémente pas encore les comportements métier propres aux 250 types de composants.


## v0.5.5 — Actions des boutons

Sélectionnez un bouton puis ouvrez **Action au clic** dans le panneau de propriétés. Les actions disponibles sont : afficher un message, afficher/masquer un composant ciblé, lire la cellule liée dans Excel ou écrire le texte du bouton dans cette cellule. Les actions d'interface fonctionnent dans l'aperçu ; les actions Excel nécessitent le complément ouvert dans un environnement Office compatible. Ces actions ne constituent pas encore un runtime autonome Flutter.


### v0.5.5 — Liaisons Excel
Les composants **Label**, **Champ de texte** et **Case à cocher** peuvent être associés à une cellule via **Connexion Excel**. En mode aperçu, le studio lit la cellule pour actualiser l'affichage; les modifications d'un champ ou d'une case sont écrites dans Excel. Cette fonction nécessite un complément Office.js ouvert dans Excel. Dans le studio autonome, l'éditeur et les projets restent utilisables, mais la liaison au classeur n'est pas active.


## v0.5.7 — Validation et actualisation

- Règles configurables pour les champs : obligatoire, longueurs min/max, bornes numériques et expression régulière.
- Les champs invalides affichent un message et ne sont pas écrits dans Excel.
- En mode aperçu, le panneau propose une actualisation manuelle des composants liés au classeur.
- L’accès au classeur requiert Office.js et un environnement Excel compatible.


## v0.5.8 — Soumission des formulaires

Les boutons peuvent désormais être configurés pour valider les champs visibles puis enregistrer les champs de saisie et cases à cocher liés au classeur Excel. L’action de réinitialisation efface les contrôles de l’aperçu sans effacer les cellules du classeur. Les écritures Excel nécessitent le complément ouvert dans Excel et une liaison de cellule valide.


## v0.5.13 — Accueil multi-mode, sources de données et backend de compte

- Écran d'accueil : nouveau projet, projets récents, import de projet et import d'un projet destiné à Excel.
- Deux modes de création : application autonome avec Excel et application autonome sans Excel.
- Panneau de configuration des sources : API REST/HTTP(S), SQLite, SQL, PostgreSQL et NoSQL ; méthode HTTP, type d'authentification et option asynchrone.
- Backend de développement local : inscription/connexion par e-mail et mot de passe, stockage SQLite, session Bearer et plan Free par défaut ; changement de plan de démonstration via l'API.
- Les sources sont pour le moment des configurations locales, pas des connexions actives à des bases de données. Ne mettez aucun secret dans un projet exporté.
- Le backend est un squelette local et ne doit pas être exposé publiquement sans durcissement de sécurité.


## v0.5.13 — Tester les API REST
1. Ouvrez **Sources de données** depuis l’accueil.
2. Ajoutez une source de type **API REST / HTTP(S)** avec son endpoint et sa méthode.
3. Cliquez sur **Tester / exécuter**. Si l’API demande une authentification, le secret est demandé au moment de l’appel et n’est pas conservé dans le projet.
4. La réponse HTTP apparaît sous la source. Si le navigateur signale une erreur CORS, le serveur distant doit autoriser l’origine locale du Studio.

Les sources SQLite, SQL, PostgreSQL et NoSQL restent des fiches de configuration, pas des connecteurs actifs. Les plans sont simulés et ne protègent pas encore les opérations du Studio. Ne déployez pas le backend de démonstration publiquement.


## v0.5.16 — Icônes, survol et mode autonome

### Bibliothèque d’icônes
Sélectionnez un composant puis ouvrez **Bibliothèque d’icônes** dans ses propriétés. La bibliothèque locale propose des icônes nommées, classées et recherchables, sans dépendance à un serveur d’icônes. Les emojis et symboles personnalisés restent pris en charge. La bibliothèque incluse est un premier ensemble commun inspiré des conventions Material/Flet ; elle ne prétend pas encore couvrir l’intégralité du catalogue Flet.

### Effets de survol des boutons
Dans les propriétés d’un bouton, configurez la couleur de fond et de texte au survol, l’échelle (agrandissement) et l’ombre. Les effets s’appliquent en mode Aperçu, pas pendant l’édition. Le réglage système de réduction des animations est respecté.

### Mode Excel ou autonome
Le champ `mode` du projet distingue `excel` et `standalone` et est exporté dans le fichier `.berkios.json`. Le mode Excel expose les liaisons et actions Excel. Le mode autonome masque ces réglages et, lors du passage vers ce mode, supprime les liaisons Excel des interfaces. Les projets autonomes restent des projets Studio : le runtime natif Flutter et les builds installables multi-plateformes ne sont pas encore livrés par cette version.


## Nouveautés v0.5.16

- **Effets de survol des boutons** : couleurs de fond et de texte, agrandissement, ombre et transitions. Les animations respectent `prefers-reduced-motion`.
- **Bibliothèque d’icônes BERKIOS** : ensemble local d’icônes nommées, catégorisées et recherchables dans les propriétés des composants. Les emojis personnalisés restent disponibles. Le catalogue est un ensemble initial inspiré des conventions Material/Flet, pas encore l’intégralité du catalogue Flet.
- **Modes distincts** : le projet conserve `mode: "excel"` ou `mode: "standalone"`. En mode autonome, les réglages de liaison Excel sont masqués et le passage au mode autonome supprime les liaisons Excel.
- **Compatibilité** : les projets plus anciens sans champ `mode` sont interprétés à partir de leurs cibles.
- **Tests automatisés** : 80 tests réussis. Le build de production n’a pas été certifié dans cet environnement.

## v0.5.17 — Accueil, icônes Flet et paquet de projet

- Utilisez **Fichier → Accueil** pour revenir au choix Excel/autonome. Choisir un mode crée un projet neuf et conserve le précédent dans Mes projets.
- La bibliothèque d'icônes inclut l'index des 10 147 entrées Material/Cupertino extraites du PDF listées dans `docs/flet_icons_liste_complete.pdf`. Recherchez par nom anglais ou famille. Le PDF donne les identifiants/codepoints ; les polices visuelles Flet devront être embarquées dans le runtime natif pour reproduire toutes les glyphes.
- Les cibles configurables incluent Windows, macOS, Linux, Android et iOS ; les projets Excel peuvent aussi utiliser les API REST.
- L'export produit désormais un paquet `.berkios` contenant le projet JSON et un checksum. Les anciens `.berkios.json` restent importables. Le checksum détecte la corruption accidentelle, il ne s'agit pas d'une signature cryptographique d'éditeur.
- Le dossier `bridge/` est un prototype sécurisé de réception locale. Il enregistre le paquet vérifié ; le pipeline Flutter et les installateurs ne sont pas encore configurés. Voir `ARCHITECTURE_BRIDGE.md`.


## v0.5.18 — Première génération Flutter via BERKIOS BRIDGE

Cette version introduit un analyseur de paquet `.berkios` et un générateur de projet Flutter source. Le nouvel exemple est `examples/gestion-stock.berkios`; son code généré est également fourni dans `examples/gestion-stock-flutter/`.

### Tester le générateur

1. Consultez `bridge/README.md` pour démarrer le Bridge local avec un jeton Bearer.
2. Envoyez `examples/gestion-stock.berkios` à `POST /api/analyze`, puis à `POST /api/generate`.
3. Le Bridge écrit un nouveau dossier dans `bridge/output/` avec `lib/main.dart`, `pubspec.yaml` et les instructions de build.
4. Pour lancer le projet généré, installez Flutter stable et exécutez `flutter pub get` puis `flutter run -d windows` depuis le dossier généré.
5. La compilation Windows par le Bridge est désactivée par défaut ; voir `bridge/README.md` pour l'activer explicitement.

**Limites v0.5.18 :** Flutter n'était pas installé dans l'environnement de préparation, donc l'exécutable Windows n'a pas pu être compilé ni validé ici. Le modèle stock est fonctionnel en mémoire mais n'enregistre pas encore les données dans SQLite. Les actions métier génériques, les builds Android/macOS/Linux et les installateurs restent à compléter.

## v0.5.21 — correction du lancement du Bridge

Le lanceur racine vérifie le port 3000 pour éviter de réutiliser une ancienne instance sans jeton. Utilisez `start.bat` à la racine ; le lanceur `bridge/start-bridge.bat` renvoie désormais vers ce point d’entrée unique.

## v0.5.20 — lancement intégré du Bridge local

Lancez `start.bat` à la racine : le script démarre le Bridge, génère un jeton temporaire et ouvre le Studio sans demander de jeton. Pour compiler Windows, Flutter et les outils C++ de Visual Studio doivent être installés et configurés. Les autres cibles ne sont pas encore compilées.

## v0.5.19 — configuration et build depuis le Studio

Le panneau Propriétés du projet comprend maintenant la version de l'application, l'image de démarrage (chemin), les langues, l'interface principale et les plateformes cibles. Les propriétés de chaque interface permettent de remplacer le thème et la police, tout en conservant son arrière-plan propre.

Le bouton « Générer et compiler l'application… » appelle le Bridge local pour le build Windows. Dans cette version, le Bridge doit déjà être lancé et le Studio demande son jeton d'accès. Le démarrage réellement automatique du Bridge ne peut pas être déclenché par une page web seule : il nécessitera un lanceur/agent desktop installé. Les builds autres que Windows ne sont pas encore implémentés dans le Bridge.


## Compilation Android (v0.5.29)

Dans BERKIOS GRAPHIC Studio, cochez Android dans « Plateformes cibles », puis ouvrez les propriétés du projet. Vous pouvez définir un identifiant de package Android tel que `com.berkios.monapplication`. Les boutons de compilation produisent :

- APK release : `build/app/outputs/flutter-apk/app-release.apk` ;
- Android App Bundle : `build/app/outputs/bundle/release/app-release.aab`.

Le script `build-android.bat` présent dans chaque projet généré permet aussi de compiler manuellement ; utilisez `build-android.bat aab` pour l’AAB. Une icône personnalisée Android est appliquée si l’icône du projet est au format PNG. Avant de publier sur Google Play, configurez une clé de signature de production dans le projet Android.

## Actions de données SQLite (schéma 1.3)

Le runtime Flutter générique accepte les actions `data-create`, `data-read`, `data-update` et `data-delete` dans `buttonAction` ou dans `events[].actions`. Elles utilisent `modelId` comme identifiant logique du modèle. `data-create` accepte `values` (objet clé/valeur) ; `data-update` accepte `recordId` et `values` ; `data-delete` nécessite `recordId` ; `data-read` peut renseigner `targetWidgetId` avec le résultat JSON. Une valeur textuelle peut utiliser `{{nomDuComposant}}` pour lire la valeur d'un champ d'entrée dont le nom correspond. Les données sont stockées dans une table SQLite locale commune, avec un payload JSON par enregistrement. Cette couche est générique : elle ne crée pas encore de tables SQL typées ni de liaison bidirectionnelle automatique.


## BERKIOS Core (expérimental)

Le compilateur contient désormais un noyau typé distinct du DSL déclaratif `.bk`. Les programmes `.bks` peuvent déclarer des fonctions, types, collections, conditions, boucles et blocs de récupération d’erreurs. Exemple : `compiler/examples/core/industrial.bks`.

Depuis le dossier `compiler` :

```powershell
node bin/berkios.mjs core examples/core/industrial.bks
```

Cette version est une fondation expérimentale. Elle ne constitue pas une certification de sûreté et ne doit pas être utilisée seule pour piloter un système critique.

## BERKIOS Core — syntaxe multilingue (préversion v0.6.68)

Le compilateur Core accepte maintenant les principales formes syntaxiques en français, anglais, espagnol et swahili. Un test exécute le calcul de moyenne dans les quatre syntaxes et vérifie l'équivalence du résultat. Voir `RELEASE_NOTES_v0.6.68.md` et `compiler/tests/core-language.test.mjs`.

**Limite :** la langue configurée par projet n'est pas encore imposée strictement dans Core et les diagnostics de Core restent à localiser. Cette étape ajoute les formes syntaxiques les plus utiles, sans prétendre que toutes les constructions du langage sont déjà disponibles dans chaque langue.


## BERKIOS Core — langue configurée

Depuis la version 0.6.69, l’API `parseCore(source, { language: "fr" | "en" | "es" | "sw" })` peut contrôler les principaux mots-clés selon la langue du projet. Voir `RELEASE_NOTES_v0.6.69.md`. Le raccordement automatique aux paramètres de projet et à l’interface Studio reste une étape ultérieure.


## BERKIOS GRAPHIC v0.7.52 — langage de programmation multilingue

Le compilateur BERKIOS Core prend en charge des syntaxes localisées en français, anglais, espagnol et swahili : variables, fonctions, types, conditions, boucles `for`/`while`, calculs, listes et gestion des erreurs. Les exemples complets sont dans `compiler/examples/core/multilingual/`. Voir `RELEASE_NOTES_v0.7.52-langage-complet-multilingue.md` pour les nouveautés et limites connues.

## v0.7.53 — Modules BERKIOS Core

Cette version ajoute les imports locaux multi-fichiers en français, anglais, espagnol et swahili. Voir `RELEASE_NOTES_v0.7.53-modules-importables.md` et `compiler/examples/core/modules/`.


## v0.7.54 — Types génériques dans BERKIOS Core

BERKIOS Core accepte désormais les paramètres de type dans les déclarations de données, par exemple `type Boite<T>` ou `type Paire<Cle, Valeur>`. Les types génériques sont vérifiés dans les champs et signatures : nombre d'arguments, paramètres inconnus et compatibilité des types composites. Cette étape pose les bases de l'extension future aux fonctions génériques et aux constructeurs. Voir `RELEASE_NOTES_v0.7.54-types-generiques.md`.


## v0.7.56 — Constructeurs et valeurs typées

BERKIOS Core peut construire des valeurs à partir des types déclarés, accéder à leurs champs et inférer des paramètres génériques simples. Les constructeurs vérifient le nombre et les types des arguments. Voir `RELEASE_NOTES_v0.7.56-constructeurs-valeurs-typees.md`.

### Version 0.7.56

Cette version ajoute les classes et les interfaces structurelles à BERKIOS Core. Les interfaces déclarent des champs typés requis et le compilateur vérifie que les classes qui les implémentent fournissent les champs attendus. Détails : `RELEASE_NOTES_v0.7.56-classes-interfaces.md`.


## v0.7.57 — Méthodes d’instance dans BERKIOS Core

Les classes peuvent maintenant déclarer des méthodes, lire et modifier leurs champs via `self` ou `this`, et appeler ces méthodes depuis les instances. Le vérificateur contrôle l’existence des méthodes, les arguments, les retours et les affectations de champs. Exemple : `compiler/examples/core/classes/compte.bks`. Détails : `RELEASE_NOTES_v0.7.57-methodes-instance.md`.
## v0.7.58 — Méthodes obligatoires des interfaces

Les interfaces BERKIOS Core peuvent définir des signatures de méthodes obligatoires. Les classes qui les implémentent sont vérifiées sur les méthodes manquantes, le nombre et les types des paramètres ainsi que le type de retour. Exemple : `compiler/examples/core/interfaces/rechargeable.bks`. Détails : `RELEASE_NOTES_v0.7.58-interfaces-methodes.md`.


## v0.7.59 — Fonctions génériques

BERKIOS Core prend en charge les fonctions génériques, l'inférence de types à partir des arguments et la vérification de cohérence des paramètres génériques. Exemple : `compiler/examples/core/generiques/fonctions-fr.bks`. Détails : `RELEASE_NOTES_v0.7.59-fonctions-generiques.md`.


## v0.7.60 — Héritage et polymorphisme des classes

BERKIOS Core prend en charge l'héritage simple avec `class Enfant extends Parent`, les champs et méthodes hérités, la redéfinition de méthodes avec signature compatible et la sélection de méthode selon le type réel de l'instance. Le compilateur détecte les classes parentes inconnues, les cycles d'héritage, les champs redéclarés et les redéfinitions incompatibles. Exemple : `compiler/examples/core/heritage/animaux-fr.bks`. Les variables polymorphes typées par une classe de base et l'héritage générique restent à développer. Détails : `RELEASE_NOTES_v0.7.60-heritage-polymorphisme.md`.


## Exemples BERKIOS CODE et formation (v0.7.62)

- Dix applications nouvelles : `examples/code-composants/`.
- Parcours développeur : `formation/README.md` et les leçons `formation/*.md`.
- Les interactions des exemples sont décrites par `widget.script.source`; `events` est vide dans ces projets.


## Version 0.7.65 — BERKIOS CODE dans chaque touche de la calculatrice

Chaque bouton de l'exemple contient son code BERKIOS CODE (`ajouter`, `effacer`, `retirer`, `evaluer`) exécuté par l'aperçu du Studio ; le chemin d'exécution des clics (`runWidgetEvents`, `runComponentScript`) a été rétabli. Voir `RELEASE_NOTES_v0.7.65-berkios-code-calculatrice.md`.

## Version 0.7.64 — calculatrice scientifique interactive

Les boutons de la maquette de calculatrice ont désormais une action runtime : saisie des chiffres/opérateurs, aperçu du résultat, effacement (`AC`), suppression du dernier caractère (`⌫`) et validation (`=`). Voir `RELEASE_NOTES_v0.7.64-calculatrice-interactive.md`.


## v0.7.82 — Comptes et abonnements

Voir `backend/README.md` et `backend/DEPLOY_VPS.md` pour les routes, la configuration VPS, l’activation super_admin et les codes de licence mensuels. Le Studio demande une connexion initiale, affiche le Profil et conserve un dernier état de compte pour reprendre le travail hors ligne.


### Bibliothèque native Batterie (v0.7.103)

Voir [`docs/BIBLIOTHEQUE_BATTERIE.md`](docs/BIBLIOTHEQUE_BATTERIE.md) pour lire le niveau et l’état d’alimentation depuis un script BERKIOS.


## v0.7.111 — publication locale du registre

Le Bridge expose maintenant un protocole de publication de paquets déclaré : `POST /api/packages/publish`, `POST /api/packages/download`, en plus du catalogue et de la résolution des dépendances. La publication exige un jeton distinct (`BERKIOS_PACKAGE_PUBLISH_TOKEN`), valide le manifeste, limite la taille, refuse les chemins dangereux et produit un reçu avec les empreintes SHA-256. Le téléchargement revérifie ces empreintes avant de retourner les fichiers.

Cette implémentation constitue un registre local de publication sur la machine du Bridge, pas encore un service SaaS multi-utilisateur ni un dépôt public déployé. Les jetons doivent être injectés via l'environnement et ne doivent pas être stockés dans le Studio.


## Import Excel vers BERKIOS
Le prototype `excel_engine/` documente et fournit une première CLI de conversion de classeurs Excel en `.berkios.json`. Voir `excel_engine/README.md` et `RELEASE_NOTES_excel_engine.md` pour les limites et commandes.


## Import Excel dans le Studio web (v0.7.149)

Le Studio navigateur peut importer localement les fichiers `.xlsx`, `.xlsm` et `.xls` depuis **Fichier → Importer un classeur Excel**. Le lecteur SheetJS est chargé depuis un CDN ; une connexion réseau est donc nécessaire pour cette fonctionnalité. Le classeur est traité dans le navigateur et n’est pas envoyé au serveur. Les macros VBA binaires ne sont pas exécutées et nécessitent une extraction séparée pour traduction. Voir `RELEASE_NOTES_v0.7.149_excel-import-web.md`.


## BERKIOS SQL — Atelier intégré (Studio 0.7.327)

Le ruban du Studio contient un onglet **Base de données** qui ouvre l'atelier BERKIOS SQL.
Il permet d'écrire, importer, enregistrer, vérifier/compiler et exporter des scripts `.bsql`.
Le compilateur produit du SQL PostgreSQL et fonctionne localement. L'exécution distante sera assurée par un service backend sécurisé dans une prochaine étape.


## BERKIOS SQL 0.4 — langage de données du Studio

BERKIOS SQL prend désormais en charge les opérations CRUD, les clés étrangères, les transactions PostgreSQL, les rôles et permissions, les migrations versionnées et la génération de modèles JSON/TypeScript. L'onglet **Base de données** du Studio contient des exemples de commandes et un exporteur de modèles.


## Version 0.7.329 — BERKIOS SQL 0.5
Voir `RELEASE_NOTES_v0.7.329_BERKIOS_SQL_0.5.md` pour le concepteur graphique de bases de données.


## Version 0.7.330 — BERKIOS SQL 0.6.0
Le Bridge fournit le moteur de données SQLite/PostgreSQL et les routes CRUD authentifiées. Voir `RELEASE_NOTES_v0.7.330_BERKIOS_SQL_0.6.md`.
