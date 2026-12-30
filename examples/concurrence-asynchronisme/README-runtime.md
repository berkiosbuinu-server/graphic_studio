# Runtime natif des programmes de concurrence BERKIOS

Les fichiers `*.berkios` de ce dossier utilisent le format déclaratif JSON `berkios-concurrency-program` exécuté par le Bridge Node.js. Ce format est distinct du langage d'interface `.bk` du compilateur.

## Exécuter l'exemple

Depuis la racine `berkios_v185`, avec Node.js 22.18 ou supérieur :

```bash
node compiler/bin/berkios.mjs concurrence examples/concurrence-asynchronisme/04-runtime-natif.berkios
```

Alias équivalent : `node compiler/bin/berkios.mjs lancer examples/concurrence-asynchronisme/04-runtime-natif.berkios`. L’ancienne commande `node bridge/run-concurrency-program.mjs <fichier>` reste disponible.

## Syntaxe prise en charge

- `formatVersion` doit valoir `1`.
- `kind` doit valoir `berkios-concurrency-program`.
- `steps` est une liste ordonnée de 0 à 100 étapes.
- Chaque étape a un `id`, une `command` de concurrence autorisée et un tableau `args`.
- Une étape peut utiliser une valeur produite plus tôt avec une référence typée, par exemple `${calcul.taskId}`. Les références inconnues ou vers une étape future sont rejetées.
- `saveAs` peut donner un autre nom à la valeur retournée.

Commandes disponibles : `async-executer`, `await-resultat`, `promesse-creer`, `promesse-attendre`, `tache-lancer`, `tache-annuler`, `parallele-executer`, `verrou-acquerir`, `verrou-liberer`, `semaphore`, `atomique-incrementer`, `file-attente-creer`, `file-attente-ajouter`, `file-attente-traiter`, `evenement-emettre`, `evenement-ecouter`, `debounce`, `throttle`.

## Sécurité et limites

Le runtime n'utilise ni `eval` ni exécution de shell. Il accepte uniquement les commandes de concurrence listées et limite le nombre d'étapes. Les variables d'état (tâches, mutex, sémaphores, files, événements et compteurs) vivent dans le processus Bridge courant ; elles ne sont pas partagées entre plusieurs processus. Les commandes qui attendent un événement ou une tâche peuvent échouer si leur délai maximal est dépassé.

Le compilateur expose maintenant ce runtime via les commandes `concurrence` / `concurrency`, ainsi que `lancer` / `run` lorsqu’un fichier `.berkios` est fourni. Le format JSON reste distinct du langage d’interface `.bk` : les commandes de concurrence ne sont pas encore des expressions intégrées au code source `.bk`.
