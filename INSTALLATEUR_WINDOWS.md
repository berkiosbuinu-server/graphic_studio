# Installation Windows — BERKIOS GRAPHIC STUDIO 2027 (Tauri 2)

La distribution Desktop officielle utilise exclusivement **Tauri 2 + Rust + WebView2**.
Electron et electron-builder ne font plus partie de la chaîne Desktop ni du Bridge.

## Prérequis pour compiler

- Windows 10/11 x64
- Node.js 22.18 ou supérieur
- Rust stable (rustup)
- Visual Studio Build Tools 2022 avec les outils C++ pour Desktop
- WebView2 Runtime (fourni sur la plupart des Windows 10/11)

## Installer les dépendances

Depuis la racine du dépôt :

```powershell
.\install-desktop-tauri.bat
```

Puis lancer le Studio :

```powershell
.\start-desktop-tauri.bat
```

## Construire l'installateur

```powershell
.\build-desktop-tauri.bat
```

Pour inclure le runtime WebView2 hors ligne :

```powershell
.\build-desktop-tauri.bat offline
```

Le bundle NSIS est créé dans :

`desktop-tauri/src-tauri/target/release/bundle/nsis/`

## Moteur d'applications Windows

Le Studio utilise le moteur natif Rust `berkios-host` et le paquet BKSP.
Le mode Application du Studio ouvre une fenêtre WebView native gérée par Tauri.
Le Bridge prépare uniquement le lecteur et son URL locale ; il ne lance aucun processus Electron.

Flutter, Web, ExcelPro, PDFLab, le compilateur et les autres services du Bridge restent indépendants de la coque Desktop.

## Dépannage

- Si Rust est introuvable, installer rustup puis rouvrir le terminal.
- Si WebView2 manque, installer le runtime Evergreen ou utiliser le build `offline`.
- Pour diagnostiquer le Bridge, consulter le journal `bridge.log` dans le dossier de logs Tauri.
