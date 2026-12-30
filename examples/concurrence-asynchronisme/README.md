# BERKIOS — Concurrence & asynchronisme

Les commandes sont enregistrées dans le registre Bridge et le catalogue du compilateur.

## Opérations actuellement autorisées pour les tâches

`async-executer`, `promesse-creer`, `tache-lancer` et `parallele-executer` n’exécutent pas de code arbitraire. Les opérations admises sont :

- `attendre`: `args = [délaiMs, valeurRetour?]` (annulable avec `tache-annuler`)
- `somme`: `args = [[nombres...]]`
- `concatener`: `args = [[valeurs...]]`
- `hachage-sha256`: `args = [texte]`

` tache-lancer` utilise un `worker_threads` Node.js pour les opérations de calcul prises en charge. `await-resultat` et `promesse-attendre` attendent un identifiant de tâche et acceptent un délai maximum facultatif.

## Synchronisation

- `verrou-acquerir(nom, timeoutMs?)` retourne un jeton de possession; fournir ce jeton à `verrou-liberer(nom, token)`.
- `semaphore(nom, action, capacité)` prend en charge `etat`, `acquerir` et `liberer`. L’acquisition est non bloquante et retourne `acquired: false` si la capacité est atteinte.
- `atomique-incrementer(nom, delta?)` utilise un compteur entier sûr au niveau du processus Bridge.
- `file-attente-creer(nom, éléments?)`, `file-attente-ajouter(nom, élément)` et `file-attente-traiter(nom)` utilisent une file FIFO bornée à 1000 éléments.
- `evenement-emettre(nom, payload?)` et `evenement-ecouter(nom, timeoutMs?)` forment un bus d’événements en mémoire, avec une petite file d’historique.
- `debounce(clé, délaiMs, valeur?)` et `throttle(clé, intervalleMs, valeur?)` s’appliquent par clé dans le processus Bridge.

## Limites importantes

L’état de concurrence est en mémoire et local à un processus Bridge : il n’est ni durable, ni partagé entre plusieurs instances. Les compteurs et verrous ne remplacent pas des transactions de base de données pour une application distribuée. Les tâches utilisent une liste blanche d’opérations, et non des chaînes de code évaluées. Les exemples `.berkios` sont illustratifs et doivent être adaptés à la grammaire exacte du compilateur BERKIOS.
