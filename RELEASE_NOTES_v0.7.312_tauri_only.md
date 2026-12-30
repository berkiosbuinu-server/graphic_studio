# BERKIOS GRAPHIC STUDIO 0.7.312 — Desktop Tauri uniquement

- Retrait de la coque Electron (`desktop/`) et des dépendances `electron` / `electron-builder`.
- Retrait de l'ancien générateur Windows Electron du Bridge (`engines/berkios/`).
- Le générateur Windows officiel du Bridge est désormais `engine: "native"` : hôte Rust `berkios-host.exe` + paquet BKSP.
- Extraction des fonctions communes du lecteur, des icônes, du cache et de la prévisualisation dans `bridge/engines/common/`.
- Le mode Application prépare un serveur loopback et ouvre une `WebviewWindow` Tauri native, avec pont Desktop et contrôle d'origine.
- Les scripts historiques `build-desktop.bat`, `install-desktop.bat`, `start-desktop.bat` redirigent vers Tauri.
- Flutter, Site, ExcelPro, PDFLab, le compilateur et les autres services du Bridge sont conservés.

## Vérifications effectuées dans l'environnement de préparation

- Bridge : 49 tests ciblés réussis (moteur Rust, serveur, mode Application, prévisualisation Web et moteur Site).
- Tauri : 28 tests JavaScript réussis (préparation, shim, fenêtre Application, capacités).
- TypeScript : le contrôle global remonte une erreur d'environnement préexistante sur `import.meta.env` dans `studio/src/atelier-loader.ts`.
- `cargo check` et build Tauri Windows non exécutés : Rust n'est pas installé dans l'environnement de préparation. Ils doivent être validés sur Windows avec Rust et WebView2.
