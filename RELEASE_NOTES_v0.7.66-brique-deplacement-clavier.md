# BERKIOS GRAPHIC v0.7.66 — Déplacement de composants et touches du clavier (exemple « brique »)

## Nouvelles commandes BERKIOS CODE (FR / EN)
- `avancer` / `advance`, `reculer` / `retreat`, `monter` / `up`, `descendre` / `down` : déplacent un composant (10 px par défaut).
- `deplacer` / `move "Cible" dx dy` et `placer` / `place "Cible" x y`.
- Propriétés lisibles : `"brique.x"`, `"brique.y"`, `"brique.largeur"`, `"brique.hauteur"` (x et y aussi modifiables avec `set`), utilisables dans `si`, `evaluer`, `set`.
- Nouvel événement clavier : `quand touche espace` / `on key space` (aussi `droite`, `gauche`, `haut`, `bas`, `entree`, `echap`, une lettre).

## Comportement dans le Studio (aperçu et mode Application)
- Le composant reste dans la page ; sa position d'origine est restaurée en quittant l'aperçu.
- Une touche traitée par un script ne déclenche pas en plus le bouton focalisé (pas de double avance avec la barre d'espace).
- Les touches sont ignorées pendant la saisie dans un champ ou une boîte de dialogue.

## Exemple : `examples/brique-qui-avance.berkios.json`
Boutons « Avancer » (clic ou Espace), « Reculer », « Recommencer » ; la brique réagit aussi aux flèches ; affichage de la position et message d'arrivée à x ≥ 700.

## Tests
- `tests/component-script.test.ts` : 10 tests (2 nouveaux : commandes/touches et simulation de l'exemple).
- Vérifié dans Chromium : clic, Espace (bouton focalisé ou non), flèches, butée à droite, Recommencer, restauration au retour en éditeur.

## Limites
- Comme le reste du code des composants, exécuté uniquement dans l'aperçu du Studio (pas dans le runtime Flutter généré).
- Les 7 échecs de tests et erreurs `tsc` liés aux fonctions de modèles de données absentes de `main.ts` (voir v0.7.65) sont inchangés.
