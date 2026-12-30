# Vérifications v0.7.135 — entrées MyGame

1. Ouvrir `examples/solitaire.berkios.json` dans Studio et passer en aperçu.
2. Cliquer sur le composant Canevas de jeu : `quand clic` doit continuer à être distribué par le runtime.
3. Dans le script du composant, lire `$jeu_x`, `$jeu_y`, `$jeu_debut_x`, `$jeu_debut_y`, `$jeu_fin_x`, `$jeu_fin_y`, `$jeu_glisse` et `$jeu_action`.
4. Redimensionner le canevas : les coordonnées doivent rester dans le repère logique configuré dans le composant.
5. Faire un clic sans déplacement : `$jeu_glisse = 0` et `$jeu_action = clic`.
6. Faire un glissement puis relâcher : `$jeu_glisse = 1` et `$jeu_action = glisser`.

Le test natif Flutter complet de glisser-déposer et la logique de piles Klondike restent à implémenter ; cette note ne les marque pas comme validés.
