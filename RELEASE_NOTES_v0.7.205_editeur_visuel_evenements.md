# BERKIOS GRAPHIC v0.7.205 — Éditeur visuel des événements

## Nouveautés
- Ajout d’un éditeur visuel dans l’inspecteur des composants.
- Sélection du déclencheur : clic, changement, validation, chargement, focus ou blur.
- Ajout d’actions sans saisie JSON : message, commande BERKIOS, navigation d’interface, actualisation, validation, impression et fermeture.
- Liste des événements configurés avec suppression individuelle.
- Conservation du format `WidgetEvent` existant et de l’éditeur JSON dans une section avancée pour assurer la compatibilité des projets.
- Contrôle des champs obligatoires et de la limite de 20 événements par composant.

## Compatibilité
Les événements créés par l’éditeur visuel utilisent exactement le même modèle que les événements existants. Les anciens projets et les configurations JSON restent pris en charge.

## Vérification
Le test ciblé `configurable-events-runtime.test.ts` valide les neuf scénarios, dont les contrôles de l’éditeur visuel.

## Limitation
L’éditeur visuel construit les actions et leurs paramètres de base. Les conditions avancées et les arguments complexes restent configurables dans la section JSON avancée.
