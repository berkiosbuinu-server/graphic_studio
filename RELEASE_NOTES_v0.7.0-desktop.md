# BERKIOS GRAPHIC — début de la version desktop (Electron)

- Nouveau dossier `desktop/` : coque Electron (fenêtre native, menu, Bridge lancé automatiquement avec jeton de session, protocole privé `berkios-studio://app`).
- Studio : pont optionnel `window.berkiosDesktop` (URL/jeton du Bridge, dialogues natifs Ouvrir/Enregistrer, ouverture par double-clic, confirmation à la fermeture). Comportement navigateur inchangé. Import `.berkios` refactoré en `importProjectText()`.
- Lanceurs Windows : `install-desktop.bat`, `start-desktop.bat`, `build-desktop.bat`. Installateur NSIS via electron-builder.
- Vérifié : Studio typecheck + 106 tests ; desktop 10 tests (dont Bridge réel). Non vérifié : exécution d'Electron et installateur (voir `desktop/README.md`).

## Correctif (premier retour d'essai)
- **« Invalid package …\default_app.asar »** lors de la génération : le Bridge tournait dans le Node d'Electron, qui traite les `.asar` comme des dossiers et faisait échouer `fs.cp` en copiant l'hôte Electron de Berkios Engine. Le Bridge est désormais lancé avec `ELECTRON_NO_ASAR=1`.
- Menu natif supprimé (doublon du ruban du Studio) ; Ctrl+O conservé ; F12 pour les outils de développement hors version installée.
- Requêtes vers Office.js / télémétrie Microsoft bloquées dans l'application desktop (messages `ERR_NAME_NOT_RESOLVED` sans effet).

## Chantier Rust : hôte natif (moteur « native », bêta)
- `host/` : workspace Rust — `berkios-pack` (format BKSP, sans dépendance, testé) et `berkios-host` (fenêtre wry/tao, **non compilé dans l'environnement de préparation**).
- Bridge : moteur `native` (`bridge/engines/native/`), empaqueteur Node compatible, `/health` décrit l'état de l'hôte. Studio : 3ᵉ choix « Hôte natif (Rust) » dans la fenêtre de génération.
- `build-host.bat` compile l'hôte. Détails, limites et état de vérification : `docs/NATIVE_HOST.md`.
