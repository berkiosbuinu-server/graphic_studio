# BERKIOS GRAPHIC v0.6.70 — langue Core enregistrée dans le projet

## Changements

- Ajout de `codeLanguage` aux propriétés persistantes du projet, séparé de `primaryLanguage` (langue de l’interface utilisateur).
- Choix disponibles dans les propriétés du projet : français (`fr`), anglais (`en`), espagnol (`es`) et swahili (`sw`).
- La valeur est conservée à l’ouverture, à la sauvegarde et à l’export/import du projet. Les anciens projets utilisent `fr` par défaut.
- Le schéma JSON documente le nouveau champ.
- La commande `berkios core fichier.bks --project projet.berkios.json` transmet la langue configurée au parseur Core, qui refuse les principaux mots-clés d’une autre langue.
- Les scripts BERKIOS CODE déclaratifs existants conservent leur sélecteur français/anglais : ils sont distincts de la syntaxe typée BERKIOS Core.

## Vérification

- Studio : 106 tests réussis, vérification TypeScript réussie.
- Compilateur : 63 tests réussis, 0 échec.

## Limites

- Le contrôle linguistique Core couvre les principaux mots-clés syntaxiques, pas encore tous les types, fonctions natives ou diagnostics.
- Le Studio enregistre le paramètre de projet ; l’éditeur déclaratif `.bk` existant n’est pas encore un éditeur Core `.bks` intégré.
- La terminologie swahilie reste à valider avec des locuteurs compétents.
