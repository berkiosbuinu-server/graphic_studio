# Rapport de validation — BERKIOS GRAPHIC v0.7.32

Date : 2026-10-20

## Tests exécutés dans l’environnement de validation

| Suite | Résultat |
|---|---:|
| Studio (`npm test`) | 150 réussis, 0 échec |
| Bridge (`npm test`) | 64 réussis, 0 échec |
| Compilateur (`npm test`) | 63 réussis, 0 échec |
| **Total** | **277 réussis, 0 échec** |

Les tests couvrent notamment le catalogue de composants, les rendus spécialisés, la validation des formulaires, la persistance et le rechargement des modèles, les pièces jointes, la signature, les plages de dates et de valeurs, ainsi que la génération Flutter et les actions CRUD.

## Limites constatées

- `npm run build` de Studio n'a pas pu être terminé : `vite: not found`, car les dépendances du projet n'étaient pas installées dans cet environnement. Une tentative `npm ci --ignore-scripts` a expiré sans installer Vite.
- Les tests sont principalement automatisés et structurels/runtime ; ils ne remplacent pas une validation manuelle sur Windows, Android et les navigateurs réels.
- La suite Studio déclare encore son exigence Node `>=22.18`, alors que l'environnement de validation contient Node `22.16.0`. Les tests ont néanmoins été exécutés avec succès.

## Conclusion

Les 277 tests automatisés existants des trois modules ont passé. La compilation de production Studio et les essais manuels multiplateformes restent à effectuer dans un environnement équipé des dépendances et des SDK nécessaires.
