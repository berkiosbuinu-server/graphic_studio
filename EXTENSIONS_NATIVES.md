# Extensions natives BERKIOS GRAPHIC — première étape

Le Bridge prend en charge un registre générique de manifestes `berkios-extension/1` dans `bridge/extensions/<id>/berkios-extension.json`.

Chaque manifeste décrit l'identifiant et la version de l'extension, ses cibles, les types de widgets et identifiants de composants qui l'activent, ainsi que les dépendances requises par cible. `bridge/extensions.mjs` valide les manifestes, découvre le registre, identifie les extensions utilisées par un projet et fusionne les dépendances. Les conflits de contraintes de dépendances sont refusés plutôt que résolus arbitrairement.

Le lecteur PDF sert de première extension de référence dans `bridge/extensions/pdf.viewer/berkios-extension.json`. Ses packages Flutter sont ajoutés uniquement quand un widget PDF est utilisé. Chaque projet généré reçoit un `berkios.lock` contenant le format du lock, la cible, les extensions utilisées, leur version, l'empreinte SHA-256 du manifeste et les contraintes de dépendances résolues.

## Adaptateurs de rendu

Le rendu du lecteur PDF est désormais séparé dans `bridge/extensions/pdf.viewer/flutter/adapter.dart`. Le manifeste déclare `dartAdapterFile`, les imports Dart et les associations `renderers` entre types de widgets et constructeur. Le générateur charge ces informations de manière générique : il ne contient plus la classe PDF ni les imports de `file_picker` et `pdfrx`, et les `case` de rendu sont produits à partir des manifestes.

Pour ajouter une extension Flutter compatible, créer un dossier `bridge/extensions/<id>/`, y placer `berkios-extension.json` et son adaptateur Dart, puis déclarer ses dépendances, imports et rendus. Le contrat actuel accepte des constructeurs de widgets sans argument qui peuvent être instanciés par `const`. Les composants ayant besoin d'un contexte ou de paramètres dynamiques demanderont une évolution du contrat d'adaptateur.

Le `berkios.lock` est généré pour chaque projet. La vérification stricte d'un lock existant, l'installation sécurisée d'extensions provenant de catalogues externes et les mises à jour explicites de versions restent des étapes ultérieures. Le registre local ne doit pas exécuter de code téléchargé arbitrairement ; les adaptateurs doivent être audités et intégrés au build.

## Lecteur vidéo (`media.video`, v0.7.290)

`bridge/extensions/media.video/` ajoute le composant natif **Lecteur vidéo** (`type: "video"`, `componentId: "media.video.player"`) à l'application Flutter générée, avec `media_kit`, `media_kit_video` et `media_kit_libs_video` (Windows, macOS, Linux, Android, iOS). Ces paquets ne sont ajoutés que si un lecteur vidéo est utilisé.

- Le composant se déclare auprès de `BerkiosVideoHub` (`bridge/runtime/berkios_script.dart`) : c'est lui qui joue le média quand le code écrit `video jouer`, `video position 30`, `{video.temps}`…
- Les vidéos intégrées au projet (data URI) sont écrites dans un dossier temporaire supprimé à la fermeture du composant.
- `dartImports` accepte désormais une clause optionnelle après l'adresse : `as nom`, `show A, B` ou `hide A, B` (ex. `package:media_kit/media_kit.dart show MediaKit, Player`). Toute autre suite est refusée. Cela évite les collisions de noms avec les autres paquets importés sans préfixe (`audioplayers`, par exemple).

