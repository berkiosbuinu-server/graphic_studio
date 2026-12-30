# v0.7.210 — Build de projets depuis un manifeste

## Ajouté
- `berkios construire <dossier-projet>` et `berkios build <dossier-projet>` reconnaissent `berkios.project.json`.
- Le manifeste définit le nom, la version, le fichier d’entrée, la langue, les ressources et les cibles JSON.
- Le build écrit l’artefact compilé, copie les ressources déclarées et génère `build-manifest.json`.
- `-o <dossier>` permet de choisir le dossier de sortie pour un build de projet. Le build fichier-à-fichier conserve son comportement précédent.
- Les chemins d’entrée et ressources sont contrôlés pour empêcher les références en dehors du dossier du projet.

## Exemple `berkios.project.json`
```json
{
  "name": "mon-application",
  "version": "1.0.0",
  "entry": "src/main.bk",
  "language": "fr",
  "resources": ["assets", "config/app.json"],
  "targets": ["json"]
}
```

## Limites actuelles
- La seule cible prise en charge est `json`; les exécutables natifs et installateurs ne sont pas générés par cette commande.
- Les dépendances de bibliothèques ne sont pas encore résolues automatiquement. Elles feront l’objet d’une étape séparée plutôt que d’être déclarées fonctionnelles prématurément.
