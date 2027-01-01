# Calculatrice scientifique — exemple d’application BERKIOS GRAPHIC

Cet exemple est une **application complète**, pas un composant du catalogue. Il montre comment les contrôles génériques (boutons, panneau d’affichage et saisie) se combinent pour former une application.

## Fonctionnalités
- Saisie au clavier et via le pavé de boutons ; expression visible en permanence.
- Résultat réactualisé pendant la saisie et calcul final via `=`.
- `AC`, suppression du dernier caractère `⌫`, parenthèses, décimales, nombres négatifs.
- Addition, soustraction, multiplication, division, modulo, puissance.
- Racine carrée, sin, cos, tan, log, ln, valeur absolue, constantes π et e.
- Choix degrés/radians, détection des erreurs et division par zéro.
- Analyseur mathématique dédié sans `eval()`.

## Exécuter
```powershell
flutter pub get
flutter run -d windows
```
Pour Android, remplacer la cible par `-d android` avec un appareil/émulateur configuré.
