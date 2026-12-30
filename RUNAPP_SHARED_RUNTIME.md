# Intégration Berkios Graphic ↔ ExcelPro RunApp

## Règle

`excel_engine/` reste responsable de l'import, de l'inventaire OOXML, de la génération d'interfaces et de la conservation des sources. Le recalcul et l'exécution VBA du chemin RunApp appartiennent au moteur Rust `berkios-excel-runtime` servi par ExcelPro API ou embarqué localement.

## Nouveaux modules

- `excel_engine/src/runtime-client.mjs` : client Cloud et adaptateur du runner local.
- `excel_engine/src/runtime-macro-binding.mjs` : associe les événements/boutons à des noms d'entrées VBA, sans générer de code.
- `runtime_flutter/berkios_client/lib/src/runtime_api_io.dart` : client REST Flutter Cloud/runner.
- `runtime_flutter/berkios_client/lib/src/runtime_ffi.dart` : client C ABI du moteur Rust local.
- `runtime_flutter/berkios_client/lib/src/runapp_archive.dart` : extraction contrôlée des packages `.runapp`.
- `runtime_flutter/berkios_client/lib/src/runapp_native_session.dart` : session FFI locale Flutter.

## Comportement du convertisseur

`convertWorkbook()` utilise maintenant `executionMode: "runtime"` par défaut :
- conserve les formules sous leur forme Excel native ;
- ne lance pas le recalcul JavaScript concurrent ;
- attache `runtimeAction` aux composants ayant une macro ;
- conserve les modules VBA dans `project.excelTranslation.macros` et dans `project.runApp.vba`;
- ne génère pas de Dart ni de BERKIOS CODE à partir du VBA.

Le mode historique est disponible explicitement avec `executionMode: "legacy-translated"` pour les anciens projets et la migration. Il ne doit pas être utilisé pour produire une nouvelle application RunApp.

## Exemple

```js
import { RunAppRuntimeClient } from './runtime-client.mjs';

const runtime = RunAppRuntimeClient.cloud({
  cloudUrl: 'https://excelpro-api.berkios.online',
  getToken: async () => authStore.accessToken,
});

const packageBlob = await runtime.createPackage(originalWorkbookFile, { title: 'Gestion de stock' });
// L'application peut ensuite télécharger/enregistrer packageBlob comme GestionStock.runapp.
const result = await runtime.createSession(new File([packageBlob], 'GestionStock.runapp'));
const macroResult = await runtime.executeMacro('ModuleStock.EnregistrerProduit');
```

Pour le mode hors connexion, le shell natif extrait le `.runapp`, puis utilise `RunAppNativeSession` et la bibliothèque Rust compilée pour sa plateforme. Le desktop peut aussi lancer `excelpro-runner` sur le dossier extrait.
