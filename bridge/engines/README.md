# Moteurs de génération BERKIOS

Le Bridge conserve trois parcours indépendants :

| Moteur | Cibles | Rôle |
|---|---|---|
| **Rust natif** (`engine: "native"`) | Windows | Assemble `berkios-host.exe` avec le lecteur BERKIOS et le paquet BKSP. |
| **Flutter** (`engine: "flutter"`) | Windows, Android APK/AAB, Web | Génère un projet Flutter puis le compile. |
| **Site** (`engine: "site"`) | Web | Génère un site HTML statique indexable. |

## Moteur Windows Rust

```
Studio compilé ──► lecteur BERKIOS ─┐
projet .berkios ─► payload BKSP ────┼─► <Nom>.exe (berkios-host.exe + payload)
hôte Rust ──────────────────────────┘
```

1. `engines/native/index.mjs` localise `berkios-host.exe` dans `engines/native/bin/`, dans le cache ou le compile depuis `host/` avec Cargo.
2. `engines/native/pack.mjs` construit le payload BKSP (chemins validés, longueur et CRC32).
3. L'exécutable Rust reçoit le lecteur compilé, le projet et `app.json`.
4. `installer.mjs` crée le paquet `.bksp` et le `Setup.exe` avec BERKIOS SETUP.
5. Les fonctions communes du lecteur, des icônes et de l'aperçu sont dans `engines/common/`. Elles ne dépendent d'aucun runtime Desktop.

### Variables d'environnement

- `BERKIOS_NATIVE_HOST` : chemin d'un `berkios-host.exe` précompilé.
- `BERKIOS_HOST_SRC` : dossier des sources Rust `host/`.
- `BERKIOS_ENGINE_HOME` : dossier de cache.
- `BERKIOS_PLAYER_DIST` : lecteur déjà compilé.
- `BERKIOS_SETUP_DIR` / `BERKIOS_BKSP_PATH` : dossier `berkios_setup` ou exécutable `bksp` précompilé.

## Mode Application du Studio

Le Bridge prépare le lecteur et le sert sur une adresse `127.0.0.1` éphémère. Le Studio Desktop demande ensuite à Tauri d'ouvrir une `WebviewWindow` native. Aucun processus Electron ni autre hôte Desktop externe n'est lancé. En mode navigateur, l'aperçu Web continue à s'ouvrir dans le navigateur par défaut.

## Prérequis Android (moteur Flutter)

La compilation APK/AAB exige Flutter, un JDK compatible, Android SDK (Platform-Tools et Build-Tools), Android SDK Command-line Tools et licences Android acceptées. Vérifier avec `flutter doctor -v` et `flutter doctor --android-licenses`.
