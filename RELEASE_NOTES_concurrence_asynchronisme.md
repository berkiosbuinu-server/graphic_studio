# Notes de version — Concurrence & asynchronisme

Ajout d’un adaptateur de concurrence local au Bridge, du registre et de la documentation :

- `async-executer` / `await-resultat`
- `promesse-creer` / `promesse-attendre`
- `tache-lancer` (worker thread) / `tache-annuler`
- `parallele-executer` (fork-join, résultats par tâche)
- `verrou-acquerir` / `verrou-liberer`
- `semaphore`, `atomique-incrementer`
- `file-attente-creer` / `file-attente-ajouter` / `file-attente-traiter`
- `evenement-emettre` / `evenement-ecouter`
- `debounce` / `throttle`

Les commandes `websocket-*` déjà présentes restent activées via l’adaptateur réseau existant. Les opérations de tâches sont limitées à une liste blanche. L’état des verrous, files, compteurs et événements est en mémoire et propre au processus Bridge.

Validation ciblée : tests `system-commands-extra.test.mjs` — 30 réussis, 0 échec.
