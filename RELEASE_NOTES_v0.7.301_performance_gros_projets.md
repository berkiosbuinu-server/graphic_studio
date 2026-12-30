# BERKIOS GRAPHIC v0.7.301 — Performance sur les gros projets (mesurée dans Chromium)

Mesures faites en lançant le vrai Studio (v0.7.300 puis ce patch) dans Chromium, en important des projets générés, puis en modifiant la position X d'un composant (40 fois, médiane).

| Projet | Ouverture | Modification | Mémoire après 40 modifications |
|---|---|---|---|
| 300 interfaces × 80 composants (24 000) — avant | 1,2 s | 229 ms | 601 Mo |
| idem — après | 0,9 s | 26 ms | 35 Mo |
| 1 interface de 3 000 composants — avant | 24 s | 11,2 s | 160 Mo |
| idem — après | 1,6 s | 230 ms | 17 Mo |
| 1000 interfaces × 80 (80 000 composants, 46 Mo) — avant (8 modifs) | 3,3 s | 642 ms | 481 Mo |
| idem — après (30 modifs) | 2,4 s | 48 ms | 86 Mo |
| 1 interface de 10 000 composants — après | 3,7 s | 769 ms | 26 Mo |
| petit projet (3 interfaces) | 0,14 s | 17 ms | inchangé |

## Causes trouvées et corrigées
1. **Traduction du Studio** (`applyStudioLanguage`) : un observateur relançait un parcours pour chaque composant ajouté au canevas (93 % du temps : 12 s par modification à 3 000 composants). Les sous-arbres du canevas sont maintenant ignorés d'emblée, et rien n'est fait en français.
2. **Historique annuler/rétablir** : chaque étape gardait une copie JSON complète du projet (≈ 14 Mo, soit > 1 Go pour 100 étapes). Il est maintenant découpé (`model/project-history.ts`) : en-tête, paquets de 64 composants du canevas actif, une chaîne par interface. Les morceaux inchangés sont partagés : une étape coûte quelques Ko. L'interface active partage son tableau `widgets` avec le canevas : il n'est écrit qu'une fois, et ce partage est rétabli à l'annulation. L'ajout de la date de modification ne ré-encode plus que l'en-tête.
3. **Sauvegarde automatique du navigateur** : sur un gros projet (sérialisation > 25 ms), elle est regroupée (500 ms) et vidée à la fermeture de l'onglet. Si le navigateur refuse (≈ 5 Mo), elle cesse de sérialiser pendant 30 s et le Studio le dit une fois (message sur « Enregistrer dans un dossier »). Petit projet : comportement inchangé.
4. **Ouverture** : le nommage des composants (`uniqueName`) était quadratique (9 s pour 10 000 composants). `uniqueNameAmong` donne exactement les mêmes noms (vérifié sur 40 suites aléatoires) en temps linéaire.
5. **Ajustement du zoom** : `fitZoom` lisait les dimensions du conteneur juste après avoir reconstruit le canevas, ce qui forçait une mise en page complète (≈ 430 ms à 10 000 composants). Les dimensions sont maintenant mises en cache et rafraîchies par le ResizeObserver existant (comportement du zoom vérifié identique lors de changements de taille de fenêtre).

## Chargement des interfaces à la demande : pas nécessaire à ces tailles
À 80 000 composants le Studio tient en 86 Mo et répond en 48 ms. Le goulot restant est le **nombre de composants d'une seule interface** (10 000 → ≈ 0,8 s par modification) : le canevas est reconstruit en entier à chaque modification. La suite utile serait un rendu incrémental / virtualisé du canevas, pas un chargement paresseux des interfaces.

## Vérifications
- Tests Studio : 1324 (1314 réussis, mêmes 10 échecs préexistants que la v0.7.300). Nouveaux : `project-history.test.ts` (8), `unique-name.test.ts` (2).
- Chromium : annuler / rétablir (petit et gros projet), sauvegarde automatique restaurée après rechargement, bascule de langue FR → EN → FR, avertissement de projet trop gros, zoom lors de redimensionnements : 14 contrôles réussis.
- Accès disque (v0.7.298/299) vérifié sur de **vrais handles de dossier Chromium** (OPFS) : écriture de 234 fichiers, relecture identique, enregistrement incrémental d'un seul module, modification externe détectée sans fausse alerte, fichiers utilisateur (README, docs/) préservés, dossier non vide → sous-dossier, zip compressé réel.

## Non vérifié
- Mémorisation du dossier lié dans IndexedDB : relire un handle OPFS depuis IndexedDB fait planter le Chromium de test (même avec du code brut sans BERKIOS) ; le motif est standard pour un dossier choisi via `showDirectoryPicker` mais n'a pas pu être exercé ici.
- Fenêtre de sélection de dossier (`showDirectoryPicker`) : non automatisable.
- Autres navigateurs que Chromium.
