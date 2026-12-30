# BERKIOS GRAPHIC STUDIO 2027 — Fabrication Linux

Ce dossier contient la chaîne de fabrication Linux. Le livrable Linux est construit nativement sur une distribution Linux ; il ne faut pas lancer ce script depuis Windows ni tenter de produire les paquets Linux par cross-compilation Windows.

## Formats produits

- **AppImage** : application portable pour les distributions Linux compatibles.
- **DEB** : Debian, Ubuntu et dérivées.
- **RPM** : Fedora, RHEL, openSUSE et distributions compatibles.

## Environnement de fabrication

- Linux x86_64 (Ubuntu 22.04/24.04 ou distribution équivalente recommandée).
- Node.js 22.18 ou plus et npm.
- Rust stable et Cargo (`https://rustup.rs`).
- Dépendances système Tauri/WebKitGTK : `libwebkit2gtk-4.1-dev`, `build-essential`, `curl`, `wget`, `file`, `libxdo-dev`, `libssl-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `patchelf`, `libgtk-3-dev`.

Installation des dépendances sur Ubuntu/Debian :

```bash
sudo apt update
sudo apt install -y build-essential curl wget file libxdo-dev libssl-dev \
  libayatana-appindicator3-dev librsvg2-dev patchelf libgtk-3-dev \
  libwebkit2gtk-4.1-dev
```

Installer Node.js 22.18+ et Rust stable, puis lancer depuis la racine du dépôt :

```bash
chmod +x linux/build-linux.sh
./linux/build-linux.sh
```

Les artefacts sont déposés dans :

```text
desktop-tauri/src-tauri/target/release/bundle/appimage/
desktop-tauri/src-tauri/target/release/bundle/deb/
desktop-tauri/src-tauri/target/release/bundle/rpm/
```

## Notes importantes

- `scripts/prepare.mjs` embarque le Node.js de la machine de fabrication comme sidecar Linux. Il faut donc construire sur Linux pour obtenir le bon binaire.
- Le script de préparation compile le Studio, prépare le Bridge et copie le compilateur, les bibliothèques, les exemples et les ressources nécessaires.
- L'hôte natif Windows `berkios-host.exe` n'est pas construit sur Linux. Les fonctionnalités qui en dépendent doivent avoir leur moteur Linux avant d'être annoncées comme disponibles dans l'édition Linux.
- L'AppImage doit être testée sur une machine Linux propre. Le format DEB déclare les dépendances WebKitGTK/GTK nécessaires.
- Les données utilisateurs doivent rester dans le répertoire de données applicatives Tauri et ne doivent pas être supprimées lors d'une mise à jour.
