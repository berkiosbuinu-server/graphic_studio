# BERKIOS GRAPHIC v0.5.65

## Générateur
- Le générateur Flutter n'a plus de cas spécial `application.kind = inventory` : un seul runtime pour tous les types d'application. Le champ `application.kind` est ignoré.
- Nouveau `dataModels[].seed` : données initiales insérées une seule fois à la création de la base SQLite locale. Validation (champ inconnu, type, champ obligatoire) et avertissement si la persistance n'est pas `sqlite`. Le Studio conserve le `seed` à l'import/export.
- L'exemple de stock devient un projet standard (modèle SQLite + tableau lié + KPI + formulaire). Reconstruction : `node scripts/build-stock-example.mjs`.
- Correctif : un `join('\n')` du Dart généré contenait un vrai saut de ligne (chaîne non terminée, projet non compilable).

## Compilateur BERKIOS CODE 0.1.1
- Correctif : `berkios valider` affichait des noms vides dans les erreurs. Les diagnostics publiés exposent `params`.

## Versions et qualité
- Toutes les versions sont alignées sur 0.5.65 ; le README généré lit VERSION.txt.
- `scripts/check-consistency.mjs` contrôle aussi la bannière du Studio, la version du compilateur et l'absence de numéro figé dans le générateur.
- Contrôle structurel du Dart généré sur tous les exemples (pas un remplacement de `flutter analyze`).

## Limites
- Le Dart généré n'a pas été compilé (Flutter absent de l'environnement de préparation).
- Perte de fonctionnalité assumée : le filtre « stocks bas » et l'ajustement de quantité de l'ancien module spécialisé ne sont pas reproduits par le runtime générique.
