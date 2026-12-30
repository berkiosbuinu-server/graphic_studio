# BERKIOS GRAPHIC v0.7.166 — Projet modulaire (socle)

## Principe
Un projet n'est plus pensé comme un seul gros JSON : c'est un **dossier de petits fichiers**.
**Une interface = un module** (`modules/<nom>.module.json`), son code BERKIOS CODE dans un fichier séparé (`modules/<nom>.bk`).
Le Bridge, le compilateur et le runtime ne changent pas : le dossier est **assemblé** en projet unique avant génération.

## Arborescence produite
```
manifest.json            index : modules, dépendances entre modules, fichiers de données
project.json             réglages (nom, cibles, langue, édition, icône, mode…)
modules/accueil.module.json   composants + canevas + disposition de l'interface
modules/accueil.bk            code de l'interface (si présent)
data/models/<modele>.model.json
data/relations.json
libraries/<id>.bkl.json
excel/*.json             métadonnées d'import Excel (si présentes)
```

## Ajouts
- `splitProject(projet)` : projet → fichiers ; `assembleProject(fichiers)` : fichiers → projet validé par `parseProject`.
- `moduleGraph(projet)` : qui ouvre/affiche quel module, cibles introuvables, modules inaccessibles depuis l'entrée.
- `manifest.json` : pour chaque module, ses `dependsOn` (déduits de `targetInterfaceId` dans les boutons/événements et de `contentDefaultInterfaceId`).
- L'Explorateur de projet affiche désormais cette arborescence réelle (un fichier par module, modèle, bibliothèque).
- Erreurs d'assemblage qui nomment le fichier fautif.

## Vérifications
- 6 nouveaux tests ; suite complète : 859 réussis, 0 échec.
- Aller-retour projet → dossier → projet sans perte sur tous les `*.berkios.json` de `examples/`.
- `tsc` : aucune erreur dans le code ajouté.

## Limites connues
- Pas encore d'écriture/lecture d'un vrai dossier sur disque : l'explorateur reste en lecture seule et le Studio sauvegarde toujours un `.berkios.json` unique (à venir : hôte Tauri, ouverture d'un dossier, enregistrement incrémental par module).
- Les liens entre modules écrits **dans le code `.bk`** (ex. ouvrir une interface par son nom) ne sont pas encore analysés dans `dependsOn`.
- Pas de contrat d'interface (paramètres d'entrée, valeurs de retour, événements publiés) ni d'espaces de noms par module : prévus ensuite.
