# BERKIOS GRAPHIC v0.7.222 — Gestion native des fenêtres

## Ajouts
- Pont IPC à liste blanche entre WebView et hôte Rust (`create`, `close`, `resize`, `move`).
- Création de fenêtres secondaires avec titre, dimensions et URL limitée à l'origine de l'application.
- Contrôle de la fenêtre courante : fermeture, redimensionnement et déplacement.
- API JavaScript `window.berkiosNative`.
- Quatre commandes de registre utilisables depuis les actions d'interface : `fenetre-native-creer`, `fenetre-native-fermer`, `fenetre-native-redimensionner`, `fenetre-native-deplacer`.
- Refus des messages IPC inconnus, limitation de taille du message, bornage des dimensions et coordonnées, et restriction des URL à l'origine autorisée.

## Tests
- Tests ciblés du moteur web et du registre : en cours de validation avec Node.js.
- Le binaire Rust doit être recompilé sur Windows via `build-host.bat` pour inclure le nouveau pont. La compilation Rust et le test graphique réel ne peuvent pas être effectués dans l'environnement de préparation car Cargo n'y est pas installé.

## Exemple en langage BERKIOS
```text
langue français
application "Fenêtres natives"
  type interface
interface Accueil
  bouton outils "Ouvrir Outils"
    quand on clique : créer une fenêtre native "Outils" 900 sur 650
  bouton taille "Redimensionner"
    quand on clique : redimensionner la fenêtre native 800 sur 600
  bouton déplacer "Déplacer"
    quand on clique : déplacer la fenêtre native 120 sur 80
  bouton fermer "Fermer cette fenêtre"
    quand on clique : fermer la fenêtre native
```
