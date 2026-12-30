# Desktop Tauri v2 (préversion)
- Nouveau dossier `desktop-tauri/` : coque Tauri v2 (Rust, WebView2) autour du Studio et du Bridge ; Electron (`desktop/`) est conservé.
- Pont `window.berkiosDesktop` identique à la version Electron : le Studio n'est pas modifié.
- SQLite local en Rust (même schéma, reprise de l'ancienne base), Bridge exécuté par un Node embarqué.
- Scripts : install-desktop-tauri.bat, start-desktop-tauri.bat, build-desktop-tauri.bat. Voir desktop-tauri/README.md.
