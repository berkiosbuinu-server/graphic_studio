# v0.7.290 — Lecteur vidéo (composant, commande `video`, bibliothèque `video`, moteurs)

## Nouveautés
- **Composant « Lecteur vidéo »** (`type: "video"`, catalogue *Affichage & contenu*, `media.video.player`) : vidéo intégrée au projet (MP4, WebM, Ogg, MOV ; 8 Mo à l'import), adresse https, affiche, barre de contrôle, boucle, sans le son, lecture automatique (toujours muette), ajustement.
- **Commande BERKIOS CODE `video`** : source, jouer, pause, basculer, arreter, volume, position, avancer, reculer, vitesse, muet, boucle, plein-ecran (fr/en/es/sw) et variables `{video.temps}`, `{video.duree}`, `{video.progression}`, `{video.etat}`, `{video.volume}`, `{video.vitesse}`, `{video.titre}`… Règles communes dans `studio/src/model/video.ts`. Voir `docs/COMMANDE_VIDEO_v0.7.290.md`.
- **Bibliothèque `video` 1.0.0** (`libraries-repo/libraries/video.bkl`, `libraries-repo/docs/video.md`) : 24 commandes (`ouvrir-video`, `lecture-pause-video`, `aller-a-video`, `volume-video`, `vitesse-video`, `boucle-video`, `plein-ecran-video`, `temps-video`, `etat-video`, `progression-video`…). Nouvelle permission de bibliothèque **`video`** (Studio, Bridge, build de release).
- **Exemple** `examples/application/media/lecteur-video.berkios.json` (vidéo de démonstration WebM de 8 s intégrée, choix de fichier, raccourcis clavier) + `scripts/build-lecteur-video-example.mjs`.

## Moteurs
| Moteur | État |
|---|---|
| Studio (aperçu) et Berkios Engine (Electron) | `<video>` natif ; lecteur conservé d'un rendu à l'autre ; `stream: true` ajouté au schéma privé `berkios://` pour les médias servis par le protocole |
| Application Flutter générée | extension `media.video` (`media_kit`), commande dans `berkios_script.dart` (`BerkiosVideoHub`), hôte généré |
| Moteur de protocole BRP | commande exécutée, état suivi, `cmd video` vers le client, événement client `media` (spécification : `PROTOCOLE_RUNTIME_v1.md` §6 ter, version du protocole inchangée) |
| Site web statique | balise `<video controls>` + fichiers `assets/video-N.ext` |

## Changements d'infrastructure
- `dartImports` des manifestes d'extension : clause optionnelle `as nom` / `show A, B` / `hide A, B` (regex `EXTENSION_IMPORT_RE`, injection refusée).
- L'analyse du générateur ne signale plus le type `video` comme « rendu comme texte ».

## Tests
`studio/tests/video.test.ts` (10), `studio/tests/example-lecteur-video.test.ts` (3), `protocol/tests/engine-video.test.mjs` (7), `bridge/tests/video-flutter.test.mjs` (4). Les suites complètes donnent les mêmes échecs préexistants que la v0.7.289 (11 Studio, 5 Bridge).

## Limites connues — à vérifier chez vous
- **`studio/dist` n'est pas reconstruit** : lancer `npm run build` dans `studio/` pour embarquer le lecteur vidéo dans le Studio et Berkios Engine livrés.
- **Dart non compilé** : aucun SDK Dart/Flutter n'était disponible. `bridge/extensions/media.video/flutter/adapter.dart` et les ajouts à `bridge/runtime/berkios_script.dart` n'ont pas été analysés. Les noms `enterFullscreen`, `exitFullscreen`, `isFullscreen` (`media_kit_video`) et les versions `^1.1.11` / `^1.2.5` / `^1.0.5` sont à confirmer avec `flutter pub get` et `flutter analyze` sur un projet généré.
- Le **rendu dans le Studio n'a pas été vu à l'écran** (écrit et testé par simulation d'hôte, pas dans un navigateur).
- Le **client Flutter BRP de référence** (`runtime_flutter/berkios_client`) n'affiche pas encore la vidéo : il ignore `cmd video` et n'émet pas l'événement `media`.
- Dans l'application Flutter, `audio` reste « non pris en charge » (inchangé).
- La table d'alias Dart générée (`generate-dart-script-tables.mjs --check`) était déjà périmée avant cette version ; seuls les deux alias `video` / `vidéo` y ont été ajoutés à la main.
- Tests pré-existants en échec, non liés : 11 Studio et 5 Bridge.
