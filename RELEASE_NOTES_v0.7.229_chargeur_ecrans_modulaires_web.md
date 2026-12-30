# BERKIOS GRAPHIC v0.7.229 — Chargeur d'écrans modulaires Web

- Ajout de `createProjectModuleRuntime(project, modules, options)` pour associer les écrans de modules aux interfaces déclaratives d'un projet.
- Ajout de `mountModularApp(container, project, modules, options)` : monte l'application Web, démarre les modules, et relie la navigation du runtime au renderer Web existant.
- Les écrans référencent `interfaceId`, validé contre `project.interfaces` avant le démarrage.
- Les modules conservent les API partagées d'état, d'événements, de services et de cycle de vie.
- Ajout de tests couvrant le rendu d'interfaces modulaires, les dépendances/services et les erreurs de référence.

Limite : cette version connecte les modules JavaScript aux interfaces `.berkios.json` existantes. Elle ne compile pas encore directement les fichiers `.bk` d'écran et le host Desktop Rust n'embarque pas encore ce chargeur de modules.
