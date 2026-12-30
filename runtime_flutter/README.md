# BERKIOS Runtime — Flutter

Ce dossier contient le schéma de projet partagé et le runtime de commandes de données pour les hôtes Flutter. Le fichier `lib/data_command_runtime.dart` implémente les commandes de tableaux (`tableau-creer`, `tableau-ligne`, `tableau-colonne`, tri, filtre, agrégation et pivot) ainsi que `stocker`, `charger` et `oublier` avec un fichier JSON persistant fourni par l'application hôte.

## Intégration dans une application Flutter

1. Créez le projet cible avec `flutter create` pour la plateforme voulue.
2. Copiez les fichiers de `runtime_flutter/lib/` dans le dossier `lib/` de ce projet.
3. Créez `BerkiosDataCommandRuntime` en lui passant un fichier de stockage placé dans le répertoire de données privées de l'application (par exemple, un chemin obtenu via `path_provider`).
4. Appelez `execute(nomCommande, arguments)` depuis le répartiteur d'événements de l'application. Les arguments suivent l'ordre défini par le registre des commandes BERKIOS.
5. Injectez un `BerkiosSqlAdapter` ou `BerkiosMediaAdapter` seulement si la cible a un pilote disponible et que les permissions correspondantes sont accordées.

Exemple de stockage :

```dart
final data = BerkiosDataCommandRuntime(storageFile: File('$appDataPath/berkios-storage.json'));
await data.execute('stocker', ['utilisateur', {'nom': 'Amina'}]);
final result = await data.execute('charger', ['utilisateur']);
```

## Limites importantes

- Le runtime de commandes est une bibliothèque, pas encore le moteur complet de rendu d'interfaces BERKIOS.
- Les adaptateurs SQL et médias sont des contrats à injecter : ce dépôt ne fournit pas encore un pilote SQLite multi-cible Windows/Android ni les implémentations natives caméra/audio/sélecteur de fichiers.
- Le code Dart doit être formaté, analysé et testé avec Flutter/Dart sur chaque cible. Si le SDK Flutter n'est pas disponible dans l'environnement de développement, aucun succès de compilation ne doit être supposé.

## Adaptateur média natif (v0.7.182)

Le générateur Flutter injecte désormais un adaptateur natif pour `fichier-choisir`, `photo-prendre`, `image-charger`, `image-redimensionner`, `image-compresser`, `audio-jouer` et `audio-enregistrer`. Les dépendances Flutter `file_picker`, `image_picker`, `image`, `audioplayers` et `record` sont déclarées dans le `pubspec.yaml` généré. `audio-enregistrer` accepte `{ "action": "stop" }` pour terminer l'enregistrement, ou `{ "durationSeconds": 10 }` pour enregistrer pendant une durée bornée.

Le générateur ne peut pas vérifier la présence des permissions OS sur la machine cible. Avant distribution Android, valider la permission microphone/caméra, les tests sur appareil réel et la résolution des dépendances. Les actions sensibles doivent passer par la politique de permissions BERKIOS avant l'appel au runtime.


## Permissions médias natives (v0.7.183)
Le Bridge déclare les permissions caméra et microphone dans le manifeste Android généré et les descriptions d’usage correspondantes dans `ios/Runner/Info.plist` lorsque ces fichiers existent. Les essais de compilation et de permission sur appareil restent obligatoires avant distribution.


## Berkios RunApp — moteur ExcelPro partagé (Cloud + Offline)

Le package `runtime_flutter/berkios_client/` expose :
- `RunAppApiClient` : sessions REST Cloud ExcelPro ou runner desktop local ;
- `RunAppArchive` : extraction contrôlée du fichier `.runapp` ;
- `BerkiosNativeRuntime` : appels FFI vers `berkios-excel-runtime` ;
- `RunAppNativeSession` : session Android/Desktop locale avec persistance du classeur JSON ;
- `RunAppActionDispatcher` : exécution des métadonnées `runtimeAction` générées par Excel Engine.

Le mode hors connexion Android utilise le même crate Rust compilé en `.so`. Voir `runtime_flutter/native/README.md` et `excelpro/runtime/scripts/build-android.sh` pour intégrer les bibliothèques natives.


### Relier les boutons et événements Flutter au runtime VBA

Le renderer BRP accepte un callback `onRunAppAction`. L'application hôte choisit le transport
Cloud ou FFI local, sans générer de Dart à partir du VBA :

```dart
final native = await RunAppNativeSession.open(
  runappFile: File(runappPath),
  applicationSupportDirectory: appSupportDirectory,
);
final dispatcher = RunAppActionDispatcher(nativeSession: native);

BerkiosRuntimeView(
  session: brpSession,
  onRunAppAction: (action, context) async {
    await dispatcher.dispatch(
      action,
      controls: Map<String, dynamic>.from(context['controls'] as Map? ?? {}),
    );
  },
);
```

Pour le Cloud, construire plutôt `RunAppActionDispatcher(cloudSession: client)`.
Le callback reçoit le `runtimeAction` du widget et son contexte (`interface`, `widget`,
`trigger`, `controls`). Les UserForms utilisent `dispatchFormEvent(form, procedure, ...)`.
Le renderer conserve le comportement BRP historique lorsqu'aucune `runtimeAction` n'est présente.
