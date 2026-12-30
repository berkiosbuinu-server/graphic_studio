# Bibliothèques natives Berkios RunApp

Le script `excelpro/runtime/scripts/build-android.sh` produit :

```text
excelpro/runtime/native/android/jniLibs/
  arm64-v8a/libberkios_excel_runtime.so
  armeabi-v7a/libberkios_excel_runtime.so
  x86_64/libberkios_excel_runtime.so
```

Pour une application Flutter hôte :

1. Installer Rust, Android NDK et `cargo-ndk`.
2. Depuis `excelpro/runtime`, exécuter `./scripts/build-android.sh`.
3. Copier les dossiers ABI de `runtime/native/android/jniLibs/` dans `android/app/src/main/jniLibs/`.
4. Vérifier les ABI Android ciblées dans `defaultConfig.ndk.abiFilters`.
5. Ajouter `berkios_client` au projet Flutter et importer `package:berkios_client/berkios_client_io.dart`.
6. Extraire le package `.runapp` vers le répertoire privé de l'application avec `RunAppArchive`.
7. Ouvrir `RunAppNativeSession` et injecter `RunAppActionDispatcher` dans le renderer.

Le binaire est construit depuis le même crate Rust que `berkios-runtime` et `excelpro-runner`. Il ne s'agit pas d'un second moteur.
