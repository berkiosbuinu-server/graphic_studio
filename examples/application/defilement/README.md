# Application défilante (v0.7.353)

`application-defilante.berkios.json` : quatre interfaces de 800 × 600 px dont le contenu dépasse la fenêtre.

| Interface | Défilement | Contenu |
|---|---|---|
| Menu | aucun (ajustée à la fenêtre) | navigation |
| Vertical | `vertical` | 12 cartes, ≈ 1 540 px de haut |
| Horizontal | `horizontal` | 10 panneaux, ≈ 3 000 px de large |
| Deux sens | `both` | grille 6 × 5, ≈ 1 940 × 1 420 px |

## Essayer
1. **Fichier → Importer**, puis ouvrez l'interface *Vertical*, *Horizontal* ou *Deux sens*.
2. **Éditeur** : le cadre pointillé « Fenêtre visible » montre la fenêtre ; les lignes « Écran 2, 3… » et « Fin du contenu » montrent le reste. Glissez un composant au-delà du cadre (près du bord, la zone défile seule) : la zone de contenu s'agrandit. Propriétés → Interface → *Défilement* permet aussi de fixer la taille du contenu.
3. **Aperçu** : barres de défilement ; les boutons utilisent `defiler fin`, `defiler debut`, `defiler droite`, `defiler vers "composant"` et `defiler position x y`.
