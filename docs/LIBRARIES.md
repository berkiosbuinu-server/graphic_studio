# Bibliothèques BERKIOS CODE (extensions)

Une bibliothèque ajoute des commandes au code des composants. C'est un **fichier JSON** (`.bkl`, format `berkios-library/1`) :
ses commandes sont des **macros** écrites en BERKIOS CODE. À l'analyse du script, un appel de macro est remplacé par les
commandes intégrées qu'elle contient. Rien n'est exécuté en dehors de ce que BERKIOS CODE sait déjà faire, donc l'aperçu du
Studio et l'application Flutter se comportent de la même façon.

## Format

```json
{
  "format": "berkios-library/1",
  "id": "systeme", "version": "1.0.0", "title": "Système",
  "description": "…", "author": "…", "license": "MIT",
  "permissions": ["presse-papiers", "fichiers", "stockage"],
  "commands": [{
    "id": "exporter-texte",
    "names": ["exporter-texte", "export-text"],
    "usage": "exporter-texte \"nom.txt\" \"Source\"",
    "summary": "Enregistre la valeur d'un composant dans un fichier texte.",
    "minArgs": 2, "maxArgs": 2,
    "body": ["telecharger %1 %2"]
  }]
}
```

- `%1`…`%9` = arguments de l'appel (avec leurs guillemets d'origine) ; `%*` = tous les arguments ; `%1` dans un texte entre guillemets est remplacé par la valeur de l'argument.
- `permissions` : `reseau`, `fichiers`, `presse-papiers`, `impression`, `audio`, `video`, `stockage`. Le Studio **déduit** les permissions des commandes du corps et refuse la bibliothèque si l'une n'est pas déclarée.
- Interdits dans un corps : en-têtes d'événement (`quand clic`, `toutes les 100 ms`, `quand touche …`) et appel d'une autre commande de bibliothèque (pas de récursion possible).
- Dans un script : le nom court (`exporter-texte …`) ou qualifié (`systeme.exporter-texte …`). Un nom déjà pris par une commande intégrée n'est disponible que sous sa forme qualifiée ; deux bibliothèques qui partagent un nom le rendent ambigu (forme qualifiée obligatoire).
- Une commande de bibliothèque s'utilise comme première commande d'une ligne ; elle ne peut pas être imbriquée après `si … alors` ou `repeter`.
- Dans un corps, `\n` entre guillemets donne un retour à la ligne (Studio depuis la v0.7.96, runtime Dart des applications depuis la v0.7.100). Une bibliothèque qui en dépend doit le vérifier au début de la commande (`set "$nl" "\n"` puis `verifier "$nl" != "n" "…"`), comme le fait `fichier-ajouter-ligne` : un moteur ancien donnerait la lettre `n`.

## Cycle de vie

1. **Catalogue** : le Bridge lit `https://github.com/berkiosbuinu-server/berkios-code/releases/latest/download/index.json` (surchargeable par `BERKIOS_LIBRARY_CATALOG_URL`). Seules les adresses `https` sont acceptées.
2. **Installation** (Studio → *Code → Bibliothèques*) : le Bridge télécharge le `.bkl`, vérifie le **SHA-256** annoncé par le catalogue, valide la structure et l'enregistre dans `%LOCALAPPDATA%\BerkiosLibraries` (ou `~/.berkios/libraries`, surchargeable par `BERKIOS_LIBRARIES_HOME`).
3. **Activation** : « Ajouter au projet » copie la définition **dans le projet** (`libraries`). Le projet reste ouvrable sans connexion, et les commandes sont disponibles dans l'aperçu et la vérification du code.
4. **Génération** : le Bridge intègre les bibliothèques du projet au Dart généré (`setActiveLibraries(...)` au démarrage). L'application finale est autonome.

## Bibliothèques fournies
| id | contenu | référence |
|---|---|---|
| `systeme` | presse-papiers, fichier texte, mémoire locale (4 commandes) | `libraries-repo/libraries/systeme.bkl` |
| `datetime` | date et heure, jours restants, durées, chronomètre (13 commandes) | `libraries-repo/docs/datetime.md` |
| `randomy` | clone du module `random` de Python : graine, entiers, listes, lois de probabilité, état (30 commandes) | `libraries-repo/docs/randomy.md` |
| `golib` | clone de `pathlib` et `os.path` de Python : lire, construire et comparer des chemins POSIX et Windows, sans disque (37 commandes) | `libraries-repo/docs/golib.md` |
| `numlib` | équivalent de NumPy : tableaux N-D, diffusion, axes, tranches, statistiques, tri, ensembles, algèbre linéaire, polynômes (164 commandes, noms NumPy et français) | `libraries-repo/docs/numlib.md` |
| `uuid` | identifiants uniques : UUID v4 (standard, hexadécimal, URN, court, sécurisé, reproductible), validation, version, normalisation, comparaison (12 commandes) | `libraries-repo/docs/uuid.md` |
| `video` | lecteur vidéo : ouvrir, lecture/pause, sauts, volume, vitesse, boucle, plein écran, état (24 commandes) | `libraries-repo/docs/video.md` |
| `pdfreader` | pagination, progression, signets, reprise de lecture, citations, zoom | `libraries-repo/docs/pdfreader.md` |
| `fichiers` | noms de fichiers sûrs, chemins, création de fichiers, espace de dossiers et fichiers de l'application (28 commandes) | `libraries-repo/docs/fichiers.md` |

## Publier une bibliothèque
Voir `libraries-repo/` (dépôt `berkios-code`) : `node scripts/build-release.mjs` construit `dist/index.json` et les `.bkl` ; un tag `v*` déclenche la release GitHub.

## Limites de la v1
- Macros uniquement : pas de bibliothèque native (Dart/plugins). `audio` et `imprimer` dans l'application Flutter restent à faire.
- Le catalogue n'est pas signé : l'empreinte SHA-256 protège contre un fichier altéré, pas contre un catalogue malveillant. Une signature (clé publique intégrée au Bridge) est prévue.
- Le Dart n'a pas été compilé dans l'environnement de développement (voir RELEASE_NOTES_v0.7.79).

## Dépendances natives : comportement v0.7.81 (première étape)

Le générateur Flutter ajoute maintenant `file_picker` et `pdfrx` uniquement si le projet contient un composant de type `pdfreader`/`pdf-reader` (ou un identifiant de composant PDF reconnu). Pour les projets sans lecteur PDF, les imports Dart et la classe de rendu PDF sont également omis. Cela évite de télécharger et compiler les packages PDF dans les applications qui n'en ont pas besoin.

Cette amélioration ne transforme pas encore les bibliothèques `.bkl` en extensions natives : le rendu du lecteur PDF reste une implémentation intégrée au générateur. La prochaine étape est de déplacer la définition du composant et son générateur Dart dans un registre d'extensions déclaratif, puis d'ajouter un verrou de dépendances par projet. Les extensions natives devront être compatibles avec un contrat versionné et ne pourront pas injecter du code arbitraire dans le moteur sans validation.

Règle de compatibilité : l'absence du lecteur PDF ne doit jamais entraîner la suppression de ses dépendances dans un projet qui l'utilise. Les dépendances sont déterminées à partir de tous les composants du projet, y compris ceux de ses interfaces secondaires.
