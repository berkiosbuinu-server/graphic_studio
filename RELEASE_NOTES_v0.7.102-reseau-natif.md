# BERKIOS GRAPHIC v0.7.102 — bibliothèque native Réseau

## Nouveauté

Ajout du composant natif **État du réseau** (`networkstatus`) pour les applications Flutter générées. Il détecte les types de réseau signalés par la plateforme (Wi-Fi, mobile, Ethernet, VPN, etc.), suit les changements et propose un bouton d’actualisation.

## Limite importante

La présence d’un réseau ne prouve pas que l’Internet est accessible. Le composant n’effectue pas de requête de test Internet et ne demande pas d’autorisation de localisation. Le support dépend de la plateforme et du plugin Flutter `connectivity_plus`.

## Validation

Le manifeste est vérifié par le registre des extensions et l’extension n’est incluse que si le projet utilise le composant. La compilation Flutter native doit être exécutée dans un environnement avec Flutter/Dart et les dépendances téléchargées.
