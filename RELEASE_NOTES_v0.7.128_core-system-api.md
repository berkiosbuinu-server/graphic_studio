# BERKIOS GRAPHIC v0.7.128 — API système initiale dans BERKIOS Core

## Objectif
Permettre aux programmes BERKIOS Core d'interroger quelques informations système directement depuis le langage, sans appel HTTP explicite.

## API disponible
- `systeme.nom()`
- `systeme.version()`
- `systeme.architecture()`
- `systeme.utilisateur()`
- `systeme.processeurs()`
- `systeme.memoire()` — retourne `total`, `libre` et `free` (octets)
- `systeme.uptime()` — secondes
- `systeme.dateHeure()` — horodatage ISO 8601
- `systeme.temporaire()` — répertoire temporaire du système

Les espaces de noms `system`, `sistema` et `mfumo` sont aussi reconnus. Les noms de méthodes localisés sont disponibles pour les méthodes correspondantes.

## Sécurité et limites
- L'API actuelle est une liste blanche d'informations en lecture seule.
- Les méthodes système reconnues refusent les arguments.
- Une méthode inconnue déclenche une erreur explicite.
- Cette API s'appuie sur Node.js et concerne le runtime BERKIOS Core sous Node; ce n'est pas encore un adaptateur universel pour navigateur, Flutter, Android ou iOS.
- Les commandes de fichiers/réseau du Bridge restent des opérations asynchrones distinctes et ne sont pas automatiquement disponibles dans ce runtime synchrone.

## Exemple
Voir `examples/systemes/diagnostic-systeme.bks`.
