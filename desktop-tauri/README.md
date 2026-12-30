# BERKIOS GRAPHIC STUDIO 2027 — version desktop Tauri v2

**Coque Desktop unique et officielle** : la fenêtre utilise **WebView2** et la coque est écrite en **Rust**. Electron et electron-builder ont été retirés du Studio et du Bridge.

## Architecture
| Élément | Rôle |
|---|---|
| `src-tauri/src/main.rs` | fenêtre, dialogues natifs Ouvrir/Enregistrer, instance unique, association `.berkios`, confirmation à la fermeture |
| `src-tauri/src/db.rs` | SQLite local (`rusqlite`), schéma Desktop commun ; les anciennes bases sont reprises automatiquement |
| `src-tauri/src/bridge.rs` | lance le Bridge (`server.mjs`) avec **Node embarqué** : port libre, jeton aléatoire par session, journal `bridge.log` |
| `src-tauri/src/emulator.rs` | démarre/arrête le service d'émulation Node, vérifie son API locale et conserve le jeton privé de l'instance |
| `runtime/emulator-host.cjs` + `runtime/emulator.cjs` | sessions mobiles, passerelle LAN `0.0.0.0`, Cloudflare Tunnel puis localhost.run, contrôle des appareils |
| `src-tauri/src/shim.js` | recrée `window.berkiosDesktop` et redirige uniquement les routes d'émulation vers l'API locale protégée |
| `scripts/prepare.mjs` | prépare les ressources, compile le Studio pour embarquer `mobile-runtime.js` et vérifie le Bridge avant `tauri dev/build` |

Le Bridge reste en Node (générateur Flutter, moteur Rust natif / Site, compilateur) : le réécrire en Rust est une étape ultérieure possible, module par module.
Sécurité : CSP stricte (aucun script externe, `office.js` bloqué), liens externes ouverts dans le navigateur du système, Bridge limité à `127.0.0.1`. L'API de l'émulateur écoute aussi uniquement sur `127.0.0.1` et exige un jeton aléatoire propre au lancement ; seule la passerelle mobile est exposée au réseau local/tunnel, avec contrôle par cookie de session.

## Ce que l'installateur embarque (rien à installer chez l'utilisateur)
| Contenu | Dossier dans `resources/` | Pourquoi |
|---|---|---|
| Studio compilé + lecteur | `player/` (et fenêtre) | interface ; lecteur du moteur Rust natif |
| Bridge | `bridge/` | génération, compilation, commandes système |
| Service d'émulation | `emulator/` | API locale protégée, sessions mobiles et passerelle/tunnel |
| Compilateur BERKIOS CODE + `VERSION.txt` | `compiler/` | importé par le Bridge |
| Bibliothèques natives | `libraries-repo/` (kpartage, kconnect, berkrypt, passo, ftplab, catalogue `.bkl`) | **importées statiquement par le Bridge : sans elles il ne démarre pas** |
| `bcryptjs` | `libraries-repo/berkrypt/node_modules/` | dépendance de berkrypt, installée à la fabrication |
| Runtime Dart | `runtime_flutter/lib/` | copié dans chaque projet Flutter généré |
| Volet Excel | `office-addin/pane/` | relais Excel du Bridge |
| Exemples | `examples/` | projets `.berkios` |
| Node.js | `binaries/node` (à côté de l'exe) | exécute le Bridge |
| Hôte natif | `bridge/engines/native/bin/berkios-host.exe` | moteur « native » (compilé à la fabrication sous Windows avec Rust ; `--no-host` pour l'ignorer) |
| WebView2 | amorce (par défaut) ou installateur complet (`build-desktop-tauri.bat offline`) | fenêtre |

`prepare.mjs` compile le Studio (sauf `--no-build`), vérifie la présence de `player/assets/mobile-runtime*.js`, copie le service d'émulation, puis lance réellement le Bridge depuis cette disposition (`/health`) : un paquet incomplet n'est plus fabriqué.

## Prérequis (poste de développement)
- Node.js 22.18+ ; Rust (https://rustup.rs) ; Visual Studio Build Tools 2022 (charge « Développement Desktop en C++ ») ; WebView2.
- Les utilisateurs finaux n'ont **rien à installer** (Node est embarqué ; l'installateur ajoute WebView2 si nécessaire).

## Utiliser
```
install-desktop-tauri.bat     (une fois : Studio + Tauri)
start-desktop-tauri.bat       (développement)
build-desktop-tauri.bat       → desktop-tauri\src-tauri\target\release\bundle\nsis\*.exe
build-desktop-tauri.bat offline   (même chose, WebView2 inclus : aucune connexion requise à l'installation)
```
Ou à la main : `cd desktop-tauri && npm install && npm run build`. Tests : `npm test` (scripts, shim et API d'émulation), `cargo test` dans `src-tauri/`.

## À valider sur votre PC (non exécuté dans l'environnement de préparation)
Testés ici : 18 tests Node (`npm test`), dont création/mise à jour/fermeture de session, refus sans jeton et redirection sécurisée du shim. La compilation Rust/Tauri et l'installateur doivent encore être vérifiés sur Windows avec Rust et WebView2.
**Non compilés ici** (pas d'accès à crates.io ni à WebView2) : l'ensemble Tauri, `db.rs`, l'installateur NSIS. Les premières erreurs éventuelles seront des
ajustements d'API Tauri/plugins (versions 2.x) : envoyez-moi la sortie de `cargo build`.
- Icône provisoire : remplacez `app-icon.png` par votre logo (carré, 1024 px) puis `npx tauri icon app-icon.png`.
- Installateur non signé (SmartScreen avertira) ; pas de mise à jour automatique.
- Node embarqué ≈ 80 Mo : installateur ≈ 40 Mo environ. Pour un hors-ligne total, passer `webviewInstallMode` à `offlineInstaller` dans `tauri.conf.json`.
- Import Excel : le Studio utilise sa conversion intégrée au navigateur (le pont `importExcel` d'Electron n'est pas reproduit) ; bases de données par projet (`data-core`) : table générique SQLite à la place (le Studio le gère).
- Intégration automatique du complément Excel (certificat, partage `C:\berkios_addin`, registre) : **non portée** depuis l'installateur Electron ; le volet est embarqué et servi par le Bridge.
- Moteur « berkios » (Electron) : télécharge l'hôte Electron au premier usage (Internet requis une fois). Moteur « native » : prêt si l'hôte a été compilé à la fabrication.
- Le téléchargement par lien `download` (export du Studio) dépend de WebView2 ; les enregistrements via `.berkios`/données passent par les dialogues natifs.
- Générer des applications Windows par « Berkios Engine » télécharge encore un hôte Electron (`npm install electron`) : c'est indépendant de la coque du Studio.

## BERKIOS Editor (fenêtre dédiée)

Le bouton « Ligne de commande » de l'accueil du Studio ouvre **BERKIOS Editor** dans une seconde fenêtre (`open_editor`, étiquette `editor`, page `editor/index.html`). `prepare.mjs` construit l'éditeur (`../editor`, sans dépendance npm) dans `dist-studio/editor/` ; la fenêtre partage le pont `berkiosDesktop` (URL et jeton du Bridge) et réutilise le Bridge embarqué pour les fichiers et l'exécution réelle (`bridge/editor-routes.mjs`, `compiler/bin/berkios.mjs`). Fermeture : l'éditeur confirme s'il reste des fichiers non enregistrés (`editor_dirty_reply`). Voir `../editor/README.md`.


## Livraison annuelle

La livraison officielle est l’application Desktop Tauri : **BERKIOS GRAPHIC STUDIO 2027**. Le navigateur sert uniquement au développement et aux tests. Voir `RELEASE_2027.md` et lancer `build-release-2027.bat` sur Windows pour fabriquer l’installateur complet.


## Mode Application — Tauri

Le bouton **Application** du Studio ne démarre aucun runtime Desktop externe. Le Bridge prépare le lecteur sur une adresse loopback `127.0.0.1`; la commande Rust `open_application_window` crée ou réutilise la fenêtre `application`. Cette fenêtre reçoit le pont `window.berkiosDesktop`, avec les permissions déclarées dans `capabilities/default.json`.

Le Bridge n'autorise en CORS que les origines `http://127.0.0.1:<port>` pour cette prévisualisation locale. La commande Rust refuse toute URL qui n'est pas une URL racine HTTP loopback et refuse les appels provenant d'une fenêtre autre que `main`.
