# BERKIOS GRAPHIC v0.7.107 — Registre commun Studio / Bridge

- Le Studio expose un modèle de validation du registre commun et une projection des composants déclaratifs externes pour intégration au catalogue.
- Le Bridge expose `/api/packages/registry` et `/api/packages/resolve` avec authentification locale.
- Les manifestes sont traités comme des données uniquement; aucun code provenant d'une bibliothèque n'est importé/exécuté.
- Le compilateur embarqué est mis à niveau en 0.8.2; le Bridge passe en 0.7.38.
- Les composants externes sont visibles dans le modèle d'intégration, mais leur rendu/génération exige toujours un adaptateur explicite par cible.
