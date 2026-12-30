# BERKIOS GRAPHIC v0.7.21 — pièces jointes réelles

## Changements

- Le FilePicker lit désormais le contenu sélectionné avec `FileReader` et le stocke dans la valeur du formulaire sous forme de métadonnées et de data URL, au lieu de conserver uniquement les noms.
- Limites explicites pour préserver la stabilité du stockage local : 1 Mo par fichier, 2 Mo cumulés par sélection.
- Les noms, tailles et actions de téléchargement sont affichés dans l'aperçu Studio.
- Les tableaux affichent un résumé des pièces jointes plutôt que la chaîne base64 complète.
- Lors du chargement d'un enregistrement à modifier, les pièces jointes enregistrées sont réaffichées et peuvent être téléchargées. Le champ natif du navigateur n'est pas prérempli (restriction de sécurité du navigateur).
- Le contenu des pièces jointes suit la valeur du champ lié au modèle et peut ainsi être conservé par la persistance de ce modèle.

## Vérification

- `npm run typecheck` : réussi.
- `npm test` : 134 tests réussis après mise à jour des tests FilePicker et du formatage des cellules.
- Le build Vite reste à exécuter avec les dépendances Vite installées.

## Limites

- Les pièces jointes sont encodées dans la valeur du champ et donc dans le stockage du modèle. Pour de gros fichiers, il faudra un stockage de fichiers dédié plutôt que `localStorage`.
- La limite actuelle est de 1 Mo par fichier et 2 Mo au total par sélection.
- La prise en charge des pièces jointes dans toutes les cibles générées doit encore être testée séparément.
