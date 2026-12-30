# BERKIOS GRAPHIC v0.6.67 — BERKIOS Core

## Objectif

Cette version pose les premières bases d’un langage généraliste typé pour la logique métier, les traitements scientifiques et les applications exigeantes. Le langage déclaratif `.bk` de BERKIOS GRAPHIC reste compatible et inchangé. Le nouveau noyau utilise l’extension `.bks`.

## Capacités initiales

- Fonctions nommées avec paramètres et type de retour.
- Types `Int`, `Float`, `Decimal`, `Bool`, `Text`, `List<T>`, `Map<K, V>` et autres noms de types réservés pour l’évolution.
- Déclarations typées, affectations et vérification statique de base.
- Listes et dictionnaires, indexation, boucles sur les listes.
- Conditions, fonctions intégrées `len`, `longueur`, `sum`, `abs`, `min`, `max`.
- Erreurs récupérables avec `try` / `catch`, erreurs explicites avec `raise`.
- Limite d’exécution pour éviter les boucles sans fin.
- Syntaxe de base bilingue français/anglais pour plusieurs mots-clés.

## Exemple

```text
module "Industrial telemetry"

type SensorReading
  sensor_id: Text
  temperature: Float
  valid: Bool

fn average(values: List<Float>) -> Float
  let total: Float = sum(values)
  return total / len(values)

fn main() -> Int
  let samples: List<Float> = [21.4, 22.1, 21.9]
  print "Average temperature: " + average(samples)
  try
    raise "Sensor calibration unavailable"
  catch problem
    print "Recoverable fault: " + problem
  return 0
```

Exécution depuis `compiler` : `node bin/berkios.mjs core examples/core/industrial.bks`.

## Limites importantes

Il s’agit d’un noyau initial, pas d’un langage déjà certifié pour la NASA ou pour des systèmes de sûreté critique. Les structures déclarées sont actuellement des métadonnées de type ; les constructeurs d’objets, les contrats avancés, les génériques complets, les tests de propriétés, la concurrence sûre, l’analyse de terminaison et la compilation native restent à développer. Une validation indépendante serait indispensable pour tout usage critique.

## Préversion — langues BERKIOS CODE
- Ajout des lexiques espagnol (`es`) et swahili (`sw`) au compilateur déclaratif `.bk`.
- Ajout d’un test de compilation minimale dans les deux langues.
- Les diagnostics restent provisoirement en anglais et BERKIOS Core typé n’est pas encore traduit.
