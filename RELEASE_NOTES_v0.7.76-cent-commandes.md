# BERKIOS GRAPHIC v0.7.76 — 100 nouvelles commandes BERKIOS CODE

Base : v0.7.75 (Desktop Tauri). Aucun fichier Tauri, Bridge ou générateur n'est modifié.

## Ajouts
- **100 commandes** pour le code des composants (`widget.script`), en français et en anglais, regroupées en 10 familles : Texte (17), Nombres (22), Logique/contrôle (11), Dates (10), Listes (13), Validation (6), Encodage (6), Conversion (1), Interface (7), Système (7).
- Contrôle : `repeter N [fois] commande` (1 000 max, compatible avec `attendre`), `sauf-si … alors commande`, `verifier … "message"`, `obligatoire "A" "B"`, `attendre 500 [ms|s]`, `confirmer`, `demander`.
- Module pur `studio/src/model/component-script-commands.ts` (catalogue `EXTRA_COMMANDS`) ; l'interpréteur `component-script.ts` le consulte après les commandes historiques, qui sont inchangées.
- Studio : nouvelles méthodes d'hôte `enable`, `focus`, `style`, `animate`, `clipboard`, `download`, `print`, `beep`, `confirm`, `ask`, `forget`, `log`. Les boîtes de dialogue passent par `askConfirm` / `askValue` (jamais `window.confirm` / `window.prompt`). L'état activer/désactiver/couleur est réappliqué après chaque rendu et n'est jamais enregistré dans le projet.
- Exemple `examples/code-composants/11-carnet-depenses-100-commandes.berkios.json` (généré par `scripts/build-cent-commandes-example.mjs`).
- Documentation `formation/08-cent-nouvelles-commandes.md`, générée par `scripts/generate-commands-doc.mjs` depuis le catalogue réel.

## Sécurité
Aucun `eval` ni JavaScript libre. `correspond` limite le motif (200 caractères), le texte (10 000) et refuse les quantificateurs imbriqués. Les commandes d'interface et de système échouent proprement quand l'hôte ne les fournit pas. `repeter`, `sauf-si` et `si` refusent une commande de contrôle imbriquée.

## Limites connues
- Dans cette version, ces commandes ne s'exécutent que dans l'aperçu du Studio (le runtime Flutter est traité en v0.7.77).
- Dans une liste, la virgule sépare les éléments : `49,5` est converti en `49.5`.
- `empreinte` (SHA-256) exige un contexte sécurisé (https ou localhost).

## Tests
- `component-script-commands.test.ts` : 100 commandes, alias FR/EN sans collision, cas nominaux, erreurs, asynchrone, branchement dans `main.ts`, couverture de la documentation.
- `example-carnet-depenses.test.ts` : exécute les scripts de l'exemple.
- Suite Studio : 436 tests, 1 échec préexistant (`FilePicker conserve les octets…`), sans rapport.
