# v0.7.306 — Atelier ExcelPro

## Décision d'architecture
Un seul Studio, pas de second Studio. La conversion Excel → projet BERKIOS appartient à l'entreprise ; elle n'est donc plus une fonction publique.

| | Studio public | Studio de l'atelier |
|---|---|---|
| Fabrication | `build-desktop-tauri.bat` | `build-desktop-tauri.bat atelier` (`VITE_ATELIER=1`) |
| Distribution | canaux publics | console admin ExcelPro › Studio |
| Convertisseur Excel dans le paquet | non | oui |
| Conversion utilisable | jamais | après connexion avec un compte **administrateur** ExcelPro |
| Projets déjà convertis (ouvrir, éditer, builder) | oui | oui |

Deux verrous indépendants : le code n'est pas livré au public (drapeau de fabrication) et, même dans l'installateur de l'atelier, rien ne s'ouvre sans session administrateur vérifiée par le serveur (`/auth/me`).

## Le serveur ExcelPro « utilise » le Studio et son Bridge
Le Bridge écoute sur `127.0.0.1` : le serveur ne peut pas le joindre. C'est le Studio qui s'annonce :

1. Toutes les 30 s, le Studio interroge son Bridge (`/health`) puis envoie `POST /studio/heartbeat` (version du Studio, version et état du Bridge, fonctions, identifiant du poste).
2. Le serveur déclare un poste **opérationnel** s'il est en ligne (≤ 120 s), à jour (`STUDIO_MIN_VERSION`, `BRIDGE_MIN_VERSION`), Bridge actif et fonctions `bridge` + `excel-convert` annoncées.
3. `POST /admin/orders/{id}/start` est refusé (409) sans poste opérationnel (désactivable : `STUDIO_REQUIRED=false`).
4. « Ouvrir dans le Studio » (console admin) met une tâche en file ; la réponse du battement suivant la remet au Studio, qui propose d'ouvrir la commande.
5. Le projet BERKIOS produit est enregistré côté serveur (`PUT /studio/orders/{id}/project`), jamais visible du client, et peut être rouvert depuis un autre poste.

Limite assumée : le serveur fait confiance à l'état déclaré par le Studio (compte administrateur authentifié). Il ne peut pas vérifier le Bridge lui-même.

## Fichiers (Studio)
`studio/src/atelier-core.ts`, `atelier-ui.ts`, `atelier-loader.ts`, `atelier.css` ; `studio/src/main.ts` (garde, menu, chargement différé) ; `studio/tests/atelier.test.ts` ; `build-desktop-tauri.bat` ; `scripts/publish-studio-release.mjs` ; Bridge/Studio 0.7.306.

## Non vérifié ici
Compilation TypeScript (`npm run build`), build Tauri et exécution du serveur FastAPI (dépendances et réseau absents de l'environnement de préparation). Vérifier après `npm run build` public qu'aucun `excel-import-browser-*.js` n'est dans `studio/dist/assets`.
