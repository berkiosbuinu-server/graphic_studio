# BERKIOS GRAPHIC v0.7.167 — Contrats entre modules (inclut v0.7.166)

## Ajouts
- Une interface peut déclarer un **contrat** (`contract`) : `params` (entrées : nom, type text/number/boolean/json, obligatoire, valeur par défaut), `returns` (sorties) et `events` (événements publiés).
- Les actions « open-interface » / « navigate-content » (boutons et événements) acceptent `args` : valeurs passées au module ouvert.
- `validateContracts(projet)` détecte : paramètre obligatoire non fourni, argument non déclaré par la cible, paramètre déclaré deux fois, cible inexistante, valeur non numérique pour un paramètre `number` (avertissement).
- Le contrat est conservé par le parseur, par l'export `.berkios.json`, par le découpage en dossier, et recopié dans `manifest.json` (`modules[].contract`).

## Vérifications
- 6 nouveaux tests ; suite complète : 865 réussis, 0 échec ; `tsc` sans erreur dans le code ajouté.

## Limites connues
- Pas encore d'éditeur de contrat dans le Studio : le contrat s'écrit pour l'instant dans le fichier du module (explorateur en lecture seule) ou dans le projet JSON.
- Le runtime Flutter/Bridge ne transmet pas encore `args` à l'interface ouverte : seule la vérification statique est en place.
- `validateContracts` n'est pas encore affiché dans l'interface du Studio.
