# Intégration BERKIOS GRAPHIC

## Formats acceptés

- `.berkios` : package applicatif BERKIOS (`format: BERKIOS_PACKAGE`, `packageVersion: 1.0`, `project`, `integrity`). Le SHA-256 du projet est vérifié avant la génération.
- `.berkios.json` : projet d'application BERKIOS GRAPHIC au format JSON.
- `.bk` : source déclarative BERKIOS CODE (option bonus). Elle est compilée par `compiler/src/index.mjs` en projet JSON.

Les fichiers `.bk` de type programme CLI qui ne produisent pas de projet d'interface ne peuvent pas être transformés en application de bureau par cette chaîne.

## Prérequis

- Windows x64.
- Node.js 22.18 ou plus récent.
- Une copie complète de BERKIOS GRAPHIC (racine contenant `bridge/` et `studio/` (`compiler/` est requis uniquement pour les sources `.bk`)).
- Le moteur BKSP compilé (`engine/target/release/bksp.exe`).
- Les composants du moteur GRAPHIC Berkios : hôte Electron Windows et lecteur BERKIOS disponibles ou téléchargeables. Le moteur GRAPHIC peut préparer ses composants au premier lancement.

## Pipeline

1. Le Designer lit le package ou projet.
2. Pour `.berkios`, il vérifie le SHA-256 du projet.
3. Pour `.bk`, le compilateur BERKIOS CODE produit un projet JSON.
4. Le projet est analysé avec `bridge/generator.mjs`.
5. `buildWithBerkiosEngine()` assemble l'application Windows.
6. BERKIOS SETUP injecte un adaptateur `buildWindowsInstaller` qui désactive le générateur Inno Setup historique.
7. Le dossier `app/` produit par GRAPHIC est empaqueté en `.bksp`.
8. `bksp build-setup` compile le Setup.exe autonome.

## Pourquoi l'appel direct au module GRAPHIC ?

L'API HTTP publique du Bridge appelle aujourd'hui le générateur d'installateur historique dans ses moteurs Windows. Le module `buildWithBerkiosEngine` expose une dépendance injectable `deps.buildWindowsInstaller`. BERKIOS SETUP appelle directement cette fonction avec un adaptateur BKSP afin de réutiliser le générateur d'application GRAPHIC sans invoquer Inno Setup.

## Limites de cette intégration initiale

- Cible prise en charge : Windows x64 uniquement, car le moteur Berkios/Electron fourni est Windows.
- Le dossier d'application Electron est empaqueté tel que produit par GRAPHIC ; les composants Electron/lecteur restent requis au build.
- La compilation et l'exécution doivent être testées sur Windows avec la distribution complète de GRAPHIC.
