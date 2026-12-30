# BERKIOS GRAPHIC v0.7.38 — Correction du blocage des onglets

- Correction de l'observateur DOM du système multilingue : il ne surveille plus les modifications de texte qu'il provoque lui-même.
- Les nouveaux panneaux restent traduits via l'observation des sous-arbres ajoutés, sans boucle de rétroaction sur les nœuds texte.
- Ajout d'un test de régression vérifiant la configuration de l'observateur et la présence des gestionnaires des onglets Studio et ruban.
- Le correctif préserve les changements fonctionnels existants du catalogue et du sélecteur de langue.
