# Architecture Desktop — Tauri uniquement

Depuis la migration 0.7.312, la seule coque Desktop supportée est `desktop-tauri/` (Tauri 2 / Rust).
Le dossier Electron `desktop/`, `electron-builder` et l'ancien générateur Windows Electron du Bridge ont été retirés.
Les scripts historiques `build-desktop.bat`, `install-desktop.bat`, `start-desktop.bat` délèguent maintenant à leurs équivalents Tauri.

Le générateur Windows du Bridge est `engine: "native"` : il assemble `berkios-host.exe` et le payload BKSP.
Le mode Application du Studio prépare une prévisualisation HTTP strictement locale, puis demande à Tauri d'ouvrir une `WebviewWindow` native.
Le serveur de prévisualisation ne lance aucun runtime Desktop externe.

Les moteurs Flutter et Site, ainsi que les services ExcelPro, PDFLab, le compilateur et les autres services du Bridge sont conservés.
