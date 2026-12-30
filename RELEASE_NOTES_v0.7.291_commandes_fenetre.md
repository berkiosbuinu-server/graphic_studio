# v0.7.291 — Commandes d'interface : fermer, redimensionner, plein-ecran, geometrie

Quatre commandes BERKIOS CODE (catégorie « Interface avancée », alias FR/EN) pilotent la fenêtre depuis le code :

| Commande | Syntaxe | Effet |
|---|---|---|
| `fermer` / `close` | `fermer ["Interface"]` | Ferme l'interface nommée (ex. `fermer "interface_1"`) ; sans argument, l'interface courante. |
| `redimensionner` / `resize` | `redimensionner ["Interface"] largeur hauteur` | Change la taille (200–4000 px). |
| `geometrie` / `geometry` | `geometrie ["Interface"] largeur hauteur [x y]` | Taille et, en option, position. |
| `plein-ecran` / `fullscreen` | `plein-ecran ["Interface"] [vrai\|faux\|basculer]` | Active/désactive le plein écran (sans option : active). |

Exemple : `quand clic` → `fermer "interface_1"`.

- Studio : l'interface est trouvée par id ou nom (casse ignorée) ; les tailles modifiées en Aperçu/Application sont restaurées à la sortie.
- Dart (bureau) : `windowManager.setSize/setPosition/setFullScreen` ; `fermer` agit sur l'interface courante. Dart non compilé.
- Catalogue : 490 commandes. Tests : 4 nouveaux dans `component-script-commands.test.ts`.
