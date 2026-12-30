# BERKIOS GRAPHIC v0.5.19 — notes de livraison

## Inclus
- Propriétés du projet dans le Studio : version, chemin du splash screen, langue principale, langues disponibles, interface principale.
- Propriétés d'interface : thème clair/sombre avec héritage et police personnalisée avec héritage ; arrière-plan et dimensions restent configurables individuellement.
- Action Studio pour envoyer le paquet `.berkios` au Bridge local et demander une compilation Windows.
- La version de l'application est reprise dans le `pubspec.yaml` généré.
- Compatibilité de lecture des anciens projets : les propriétés nouvelles sont facultatives dans le schéma et reçoivent des valeurs par défaut à l'import.

## Limites connues à ne pas confondre avec des fonctionnalités terminées
- Le Bridge doit être lancé séparément. Une page web Vite ne peut pas démarrer elle-même un processus local ; le lancement automatique exige un agent desktop/installateur.
- Le Studio demande le jeton du Bridge. La compilation réelle reste désactivée par défaut par le Bridge tant que `BERKIOS_ENABLE_FLUTTER_BUILD=1` n'est pas configuré côté Bridge.
- Le pipeline de compilation livré ne prend en charge que Windows. Android, Linux, macOS et iOS ne sont pas compilés par cette version.
- Le chemin du splash screen et les propriétés thème/police sont enregistrés dans le projet ; leur application complète par le générateur/runtime Flutter reste à terminer.
- Aucun build Flutter réel n'a été effectué dans cet environnement.

## Vérifications exécutées
- `tsc --noEmit` : réussi.
- `node --experimental-strip-types --test tests/*.test.ts` dans `studio` : 85 tests réussis.
- `node --test tests/*.test.mjs` dans `bridge` : 4 tests réussis.
- `node --check server.mjs` et `node --check generator.mjs` : réussis.
