# v0.7.23 — dialogues compatibles WebView et multiplateforme

- Remplacement de tous les appels `window.confirm()` par la boîte de dialogue intégrée `askConfirm()`, notamment pour supprimer un enregistrement, un champ ou un modèle.
- Remplacement des appels `window.prompt()` par des champs de dialogue intégrés pour l’authentification REST, le corps JSON et le jeton du Bridge.
- Le dialogue du jeton Bridge est désormais asynchrone et ses appels attendent la réponse de l’utilisateur.
- Objectif : éviter les API de dialogue natives non prises en charge dans certaines WebViews, compléments Office et conteneurs embarqués.
- Vérifications : Studio 134/134 tests réussis ; `tsc --noEmit` réussi. La construction Vite complète n’a pas pu s’exécuter car la dépendance locale `vite` est absente de l’environnement. Les essais réels sur Web, Windows et Android restent nécessaires.
