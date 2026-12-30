# BERKIOS Excel Sync — conception et contrat v0.1

## État de cette livraison

Cette livraison ajoute le **noyau client de synchronisation** au complément Office existant :
- capture du classeur via Office.js (valeurs et formules des plages utilisées) ;
- snapshots identifiés par classeur et feuille ;
- comparaison cellule par cellule avec adresses A1 ;
- détection des modifications concurrentes sur la même cellule ;
- file d'attente hors connexion (adaptateur `localStorage` et adaptateur mémoire pour tests) ;
- client HTTP avec reprise des envois en attente.

Le panneau Excel existant reste fonctionnel pour le relais Studio. Cette première étape n'active pas encore un ruban Office personnalisé ni un service cloud de production. Le client attend les routes serveur ci-dessous. Il ne faut donc pas présenter cette livraison comme une synchronisation multi-utilisateur déjà opérationnelle.

## Architecture cible

```text
Excel Desktop / Excel Web
   └── Office.js Task Pane (BERKIOS Excel Sync)
         ├── captureWorkbook() -> snapshot
         ├── diffSnapshots() -> changements
         ├── reconcileChanges() -> conflits
         └── queue locale -> push / pull
                    |
                    HTTPS + Bearer token
                    |
BERKIOS Sync API (serveur)
   ├── Authentification / autorisation tenant
   ├── Registre des classeurs et membres
   ├── Versions et journal append-only
   ├── Déduplication par operationId
   ├── Détection de conflits
   └── Historique / présence
                    |
              PostgreSQL
```

## Contrat API à implémenter côté serveur

Base : `/api/v1/excel-sync`

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/status` | disponibilité, version API |
| POST | `/workbooks/connect` | associer un classeur à un espace |
| GET | `/workbooks/:id/changes?sinceVersion=N` | récupérer les opérations après N |
| POST | `/workbooks/:id/changes` | soumettre un lot avec `baseVersion` |
| GET | `/workbooks/:id/history` | historique des opérations |
| GET | `/workbooks/:id/conflicts` | conflits non résolus |
| POST | `/workbooks/:id/conflicts/:conflictId/resolve` | résoudre un conflit |

### Exemple d'envoi

```json
{
  "id": "pc-1-unique-operation-id",
  "workbookId": "ventes-2026",
  "deviceId": "pc-1",
  "baseVersion": 18,
  "snapshotHash": "sha256:...",
  "changes": [
    {
      "type": "cell",
      "sheet": "Ventes",
      "address": "B2",
      "before": 10,
      "after": 15,
      "beforeFormula": null,
      "afterFormula": null
    }
  ]
}
```

Réponses attendues :
- `200` : accepté, nouvelle version et opérations à appliquer ;
- `202` : accepté dans une file serveur ;
- `409` : conflit de version, avec identifiants et valeurs concurrentes ;
- `401/403` : authentification ou autorisation refusée ;
- `422` : opération invalide.

Chaque classeur doit être rattaché côté serveur à un tenant et à des membres autorisés. Le serveur ne doit jamais accepter un `tenantId` arbitraire fourni par le client. Il le déduit du jeton authentifié.

## Règles de résolution des conflits

1. **Cellules distinctes** : fusion automatique.
2. **Même cellule, même valeur et même formule** : opération idempotente, pas de conflit utilisateur.
3. **Même cellule, valeurs différentes** : conflit à présenter à l'utilisateur.
4. **Suppression/ajout de feuille ou changement structurel** : validation manuelle dans cette première version.
5. **Macros VBA** : le complément ne prétend pas capturer toutes les mutations faites par les macros. Une macro peut modifier le classeur sans fournir un événement Office.js exploitable. Prévoir un connecteur Windows natif ou une macro d'intégration explicite pour ce cas.

## Sécurité et fiabilité

- HTTPS obligatoire hors machine locale.
- Jetons courts, révocables, liés à un utilisateur et à un appareil.
- Autorisation tenant/classeur vérifiée sur chaque route.
- Taille maximale des snapshots et des lots.
- Validation des noms de feuilles, adresses A1 et types de valeurs côté serveur.
- Journal append-only, identifiant d'opération unique et idempotence.
- Chiffrement des secrets ; aucun mot de passe dans le classeur.
- La file locale doit être protégée et vidée seulement après accusé de réception serveur.
- Les valeurs/formules peuvent contenir des données sensibles : définir une politique de conservation et de chiffrement avant déploiement.

## Tests

Depuis `office-addin/sync` :

```bash
node --test tests/*.test.mjs
```

Les tests couvrent le diff, le conflit sur cellule, la mise en file hors connexion et la validation de l'identifiant de classeur.

## Étapes suivantes

- Étape 2 : API serveur PostgreSQL, migrations, contrôle d'accès tenant et tests multi-utilisateurs.
- Étape 3 : panneau Office avec Connecter, Synchroniser, État serveur, Hors connexion, Historique, Conflits et Utilisateurs.
- Étape 4 : commandes de ruban Office via `VersionOverrides` et déploiement centralisé Microsoft 365.
- Étape 5 : connecteur Windows natif pour les macros VBA et les scénarios Excel avancés.
