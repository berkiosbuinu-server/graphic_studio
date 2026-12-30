# v0.7.310 — BERKIOS GRAPHIC STUDIO 2026

## Identité et distribution
- L’accueil affiche désormais **BERKIOS GRAPHIC STUDIO 2026**. Le nombre 2026 est mis en valeur visuellement et le numéro technique reste affiché séparément.
- Le produit annuel à distribuer est l’application Desktop Tauri Windows. Le navigateur est conservé pour le développement et les essais.
- Le paquet Tauri embarque, via `prepare.mjs`, Studio, BERKIOS Editor, Bridge, compilateur, bibliothèques, runtimes, relais Excel, lecteur, émulateur, Node.js et exemples.

## Droits des abonnements
- Free : 50 composants ; création autonome et CLI ; aucun build mobile/Web/Desktop.
- Starter : 150 composants ; création autonome, CLI et build mobile ; pas de build Web/Desktop, Excel ou création de sites.
- Pro : composants illimités, tous les builds, CLI, Excel et création de sites.
- Premium : toutes les capacités Pro ; co-working à venir, non activé.
- Le Bridge contrôle les droits de build, Excel et sites Web. Le binaire Tauri de production active automatiquement `BERKIOS_ACCOUNT_ENFORCEMENT=1`.

## Vérifications réalisées
- 3 tests de matrice des droits Studio réussis.
- 3 tests d’intégration Bridge (Free, Starter, Pro) réussis.
- 11 tests Bridge ciblés de base réussis.
- 7 tests de disposition de l’accueil réussis.
- 1 test de cycle d’abonnement backend réussi.
- La suite complète Bridge a encore 5 échecs préexistants dans des tests de génération/catalogue et 2 tests ignorés ; ils ne concernent pas les nouveaux contrôles d’abonnement.

## Fabrication
L’installateur NSIS n’a pas été compilé dans cet environnement : il ne dispose pas de Node.js 22.18+ ni de la chaîne Rust/MSVC Windows. Pour fabriquer le livrable final sur Windows, exécuter `build-desktop-tauri.bat` à la racine ou `desktop-tauri\build-release-2026.bat`.
