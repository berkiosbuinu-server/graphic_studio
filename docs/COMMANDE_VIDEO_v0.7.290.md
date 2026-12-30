# Commande `video` (BERKIOS CODE) — v0.7.290

Pilote le composant **Lecteur vidéo**. Alias : `vidéo`. Une seule vidéo est pilotée à la fois : celle du dernier composant désigné par `video source`, sinon le premier lecteur de l'interface.

| Syntaxe | Effet |
|---|---|
| `video source "nom"` | Choisit la vidéo : composant Lecteur vidéo (sa vidéo intégrée ou son adresse), sélecteur de fichier, champ de texte ou adresse `https://…`. |
| `video jouer` · `pause` · `basculer` · `arreter` | Lecture, pause, lecture/pause, arrêt (retour au début). |
| `video volume 50` | Volume 0–100 ; `+10` / `-10` en relatif. |
| `video position 90` | Position : secondes, `m:ss`, `h:mm:ss` ou `50%`. |
| `video avancer 10` · `reculer 10` | Saut en secondes (10 par défaut). |
| `video vitesse 1.5` | 0,25 à 4 ; `+0.25` / `-0.25` en relatif ; `normal` = 1. |
| `video muet oui` · `non` · `basculer` | Coupe ou rétablit le son. |
| `video boucle oui` · `non` · `basculer` | Lecture en boucle. |
| `video plein-ecran` | Bascule le plein écran (à lancer depuis un clic ou une touche). |

Les actions existent aussi en anglais (`play`, `pause`, `toggle`, `stop`, `seek`, `forward`, `back`, `speed`, `mute`, `loop`, `fullscreen`), espagnol et swahili.

## Variables
`{video.temps}` (m:ss) · `{video.duree}` · `{video.progression}` (0–100) · `{video.etat}` (Aucune vidéo, En lecture, En pause, Arrêtée, Terminée, Erreur) · `{video.volume}` · `{video.vitesse}` · `{video.titre}` · `{video.largeur}` · `{video.hauteur}` · `{video.muet}` · `{video.boucle}` · `{video.erreur}` · `{video.source}`.

## Sécurité
Sources acceptées : adresse `http(s)` sans identifiants, vidéo intégrée au projet (`data:video/mp4|webm|ogg|quicktime`), fichier choisi par l'utilisateur. Refusées : `javascript:`, `file:`, adresses avec identifiant, tout autre schéma. Permission de bibliothèque associée : `video`.

## Où c'est implémenté
`studio/src/model/video.ts` (règles communes) · `component-script.ts` (commande) · `studio/src/main.ts` (aperçu et Berkios Engine) · `protocol/engine.mjs` (moteur BRP, voir `PROTOCOLE_RUNTIME_v1.md` §6 ter) · `bridge/runtime/berkios_script.dart` + `bridge/extensions/media.video` (Flutter) · `bridge/engines/site/index.mjs` (site statique).
