# BERKIOS GRAPHIC v0.7.78 — icône de l'application et correctif Dart

## Corrigé
- **L'application générée affichait le logo Flutter** : sans icône dans le projet (cas de tous les exemples), le Bridge n'écrivait rien et laissait l'icône du squelette `flutter create`. Il applique maintenant le **logo BERKIOS GRAPHIC** (`bridge/assets/default_app_icon.png`) quand l'utilisateur n'a pas défini la sienne.
- **Icône du projet ignorée selon son format** : un SVG était écarté sans message, un ICO n'alimentait que Windows. Le Studio convertit désormais aussi le SVG en PNG à l'import ; le Bridge extrait le PNG contenu dans un ICO pour Android et le Web.
- L'icône est écrite partout : `assets/app_icon.png` (Android via `flutter_launcher_icons`, exécuté désormais systématiquement), `windows/runner/resources/app_icon.ico`, `web/favicon.png` et `web/icons/*`.
- Un format non convertible produit un avertissement dans le README du projet (« Réimportez l'icône… ») au lieu d'être ignoré en silence.
- `bridge/runtime/berkios_script.dart` : correctif de typage de la commande `sous-texte` (`.toInt()`), fourni par l'utilisateur après `flutter build`.

## Limites
- Les icônes Web utilisent la même image pour toutes les tailles (Flutter/navigateur la redimensionnent).
- macOS, Linux et iOS ne sont pas concernés (cibles non compilées par le Bridge).
- Non compilé avec Flutter dans l'environnement de développement.

## Tests
- Bridge : 78 tests (3 nouveaux : logo par défaut, ICO contenant un PNG, format non convertible). Studio : 436/437 (échec préexistant `FilePicker…`).
