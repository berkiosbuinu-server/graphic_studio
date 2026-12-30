# BERKIOS GRAPHIC v0.7.17 — finition des contrôles de formulaire

## Modifications
- Les tags ajoutés dans l’aperçu peuvent maintenant être retirés individuellement, et la valeur composite est mise à jour.
- Les champs de fichiers affichent les noms sélectionnés et transmettent ces noms comme valeur du contrôle. Le contenu binaire des fichiers n’est pas chargé automatiquement dans le modèle.
- Les plages de dates synchronisent les limites min/max et signalent une date de fin antérieure à la date de début.
- Ajout d’un test de non-régression sur ces comportements.

## Vérifications locales
- `npm run typecheck` : réussi avec Node.js 22.16.0 et les dépendances déjà présentes.
- `npm test` : 124 tests réussis.
- `npm run build` : non certifié dans cet environnement, car le binaire Vite n’est pas installé localement.

## Limites
- Les composants spécialisés restent au statut `preview` tant que la génération native et les liaisons complètes à chaque modèle cible ne sont pas vérifiées.
- Les noms de fichiers sont transmis comme texte ; l’upload du contenu vers une API ou le stockage binaire SQLite nécessite une action/source de données explicite.
- La signature numérique demeure planifiée.
