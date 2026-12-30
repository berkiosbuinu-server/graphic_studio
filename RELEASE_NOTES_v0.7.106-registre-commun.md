# BERKIOS GRAPHIC v0.7.106 — contrat de registre commun

- Ajout de la spécification `berkios-package/1` pour bibliothèques, composants et outils.
- Ajout dans BERKIOS CODE d'un validateur de manifeste, d'un chargeur de registre local et d'un résolveur de dépendances transitives.
- Génération en mémoire d'un verrou reproductible `berkios-lock/1`, avec empreintes des manifestes quand disponibles.
- Refus des paquets inconnus, cycles, cibles non supportées et incompatibilités de version simples.
- Aucun code arbitraire n'est exécuté pendant la découverte des manifestes.
- Le registre natif historique du Bridge reste pris en charge ; son adaptateur vers le registre commun est une étape suivante.
