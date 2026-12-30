# BERKIOS GRAPHIC v0.7.8 — Persistance locale des formulaires

## Ajouts
- Nouvelles actions configurables sur les boutons : « Enregistrer les données localement » et « Restaurer les données enregistrées ».
- Les valeurs sont enregistrées au format JSON dans le stockage local de l'application.
- Isolation des données par projet et par interface afin d'éviter les collisions entre formulaires.
- Prise en charge des champs texte, cases à cocher, interrupteurs, listes, radios et curseurs lorsque leur contrôle natif est rendu.
- Réévaluation de la validation des champs texte lors de la restauration.
- Messages explicites lorsque le stockage est vide, indisponible ou contient des données invalides.

## Limites connues
- Cette fonctionnalité est une persistance locale basée sur localStorage, adaptée aux petites données de formulaire. Elle ne constitue pas une base de données SQLite et ne synchronise pas les données entre appareils ou profils.
- Les données sont conservées dans le profil local de l'application/navigateur. Elles peuvent disparaître si les données de site sont effacées.
- Build complet TypeScript/Vite et test manuel Windows à effectuer dans un environnement avec dépendances installées.
