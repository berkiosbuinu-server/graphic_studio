# BERKIOS GRAPHIC v0.7.103 — Bibliothèque native Batterie

## Nouveautés

- Nouvelle bibliothèque `batterie` v1.0.0 pour lire le niveau de batterie et l’état d’alimentation dans les applications Flutter générées.
- Commandes `niveau-batterie`, `etat-batterie` et `lire-batterie`.
- Le runtime Dart utilise `battery_plus`; la dépendance est déclarée dans le `pubspec.yaml` généré.
- Les alias des commandes sont synchronisés depuis le catalogue du Studio.

## Exemple

```text
quand ouverture
  lire-batterie "$niveau" "$etat"
  message "Batterie : $niveau % — $etat"
```

## Limites

Le support et les valeurs retournées dépendent de la plateforme et de l’appareil. Certains ordinateurs de bureau n’exposent pas de batterie ; dans ce cas le niveau peut être indisponible. La lecture native doit être validée par compilation et exécution Flutter sur chaque plateforme cible. L’aperçu du Studio ne simule pas le matériel.
