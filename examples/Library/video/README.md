# Application média — Lecteur vidéo

`lecteur-video.berkios.json` est un lecteur vidéo complet construit avec le composant **Lecteur vidéo**, la commande intégrée `video` et la bibliothèque `video` (embarquée dans le projet : rien à installer).

## Ce que montre l'exemple
- lecture / pause (bouton ou **Espace**), ±10 s (boutons ou **←** **→**), début, arrêt, muet ;
- volume (− / +), vitesse (plus lent / plus vite / 1×), boucle, plein écran ;
- curseur « aller à » (pourcentage de la durée) et barre de progression, temps `m:ss / m:ss`, état et titre rafraîchis 4 fois par seconde ;
- **choix d'un fichier** vidéo (MP4, WebM, Ogg…) avec le sélecteur de fichier, et retour à la vidéo de démonstration.

La vidéo de démonstration (`demo.webm`, 8 s, 320×180, VP8 + Opus, ≈ 100 Ko) est intégrée au composant.

## Utilisation
- **Studio** : ouvrir le fichier, passer en aperçu, cliquer sur « Lecture ».
- **Application Flutter** : générer via le Bridge ; l'extension `media.video` ajoute `media_kit` au `pubspec.yaml` (voir `EXTENSIONS_NATIVES.md`). Lancer `flutter analyze` sur le projet généré.

## Écrire son propre lecteur
```
quand clic                       # sur un bouton
  ouvrir-video "lecteur"         # bibliothèque video… ou, sans bibliothèque :
  video source "lecteur"
  video jouer
  video position 1:30
  video vitesse +0.25
```
Variables : `{video.temps}`, `{video.duree}`, `{video.progression}`, `{video.etat}`, `{video.volume}`, `{video.vitesse}`, `{video.titre}`…
Détail de la bibliothèque : `libraries-repo/docs/video.md`.

## Régénérer l'exemple
```
ffmpeg -y -f lavfi -i "testsrc2=size=320x180:rate=15:duration=8" -f lavfi -i "sine=frequency=440:duration=8:sample_rate=24000" \
  -vf "drawtext=text='BERKIOS %{pts\:hms}':fontcolor=white:fontsize=22:x=(w-text_w)/2:y=h-30:box=1:boxcolor=black@0.5" \
  -c:v libvpx -b:v 90k -crf 34 -deadline good -cpu-used 4 -c:a libopus -b:a 16k -ac 1 -shortest examples/application/media/demo.webm
node scripts/build-lecteur-video-example.mjs
```
