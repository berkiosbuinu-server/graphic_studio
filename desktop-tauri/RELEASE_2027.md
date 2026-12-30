# BERKIOS GRAPHIC STUDIO 2027 — Livraison Desktop Tauri

Édition commerciale : **BERKIOS GRAPHIC STUDIO 2027**. Version technique : **0.7.310**. L'application Desktop Tauri est le produit annuel distribué ; le navigateur sert au développement et aux tests.

## Contenu embarqué

Le script `scripts/prepare.mjs` assemble le Studio compilé, BERKIOS Editor, le Bridge local, le compilateur BERKIOS CODE, les bibliothèques, le runtime Flutter/Dart, le relais Excel, le lecteur BERKIOS, le service d'émulation, Node.js embarqué et les exemples.

## Windows — EXE et MSI

Sur Windows 10/11, installer Node.js 22.18+, Rust stable avec cible MSVC, Visual Studio Build Tools avec « Desktop development with C++ », et les outils WiX requis pour le paquet MSI. Puis lancer :

```bat
build-windows-2027.bat
```

Sorties :
- Installateur NSIS `.exe` : `src-tauri/target/release/bundle/nsis/`
- Installateur Windows Installer `.msi` : `src-tauri/target/release/bundle/msi/`

Le fichier `.exe` est l'installateur NSIS, pas une version portable autonome. Tauri ne produit pas un exécutable portable autonome avec cette configuration.

## Linux — AppImage, DEB et RPM

Voir `../linux/README.md`. Sur Linux, installer les dépendances système, Node.js 22.18+ et Rust stable, puis exécuter depuis la racine :

```bash
./linux/build-linux.sh
```

Sorties dans `src-tauri/target/release/bundle/{appimage,deb,rpm}/`.

La fabrication Linux doit se faire sur Linux : le script embarque le Node.js correspondant à la plateforme courante. L'hôte natif Windows n'est pas compilé dans le build Linux ; les fonctionnalités reposant sur cet hôte nécessitent un moteur Linux dédié.

## Permissions et licences

Les builds Rust de production lancent le Bridge avec `BERKIOS_ACCOUNT_ENFORCEMENT=1` et `BERKIOS_ACCOUNT_API_URL=https://api.berkios.online`. Les routes protégées du Bridge appliquent donc les droits du compte en production. Le mode hors ligne avec bail signé de 24 h exige que la clé publique de production soit fournie à l'application via `BERKIOS_LICENSE_PUBLIC_KEY_FILE`.

## Identité annuelle

L'identité commerciale change chaque année (2027, 2027, etc.) ; la version technique suit son propre cycle. Ne pas changer l'identifiant `com.berkios.graphic.studio` ni supprimer les données utilisateur lors d'une mise à jour annuelle.
