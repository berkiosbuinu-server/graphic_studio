# Application d'alphabétisation — « Lire et écrire » (méthode syllabique)

`alphabetisation-syllabique.berkios.json` : une application complète pour apprendre à lire et à écrire, construite avec BERKIOS CODE (8 interfaces, 147 composants). Aucune bibliothèque à installer.

## Parcours pédagogique (méthode syllabique)
Lettres → syllabes « consonne + voyelle » → mots → écriture. Les consonnes sont bleues, les voyelles rouges, partout.

| Interface | Ce que fait l'apprenant |
|---|---|
| **Accueil** | Choisit une activité ; voit ses étoiles (mémorisées entre deux lancements) ; peut les remettre à zéro. |
| **L'alphabet** | Touche une des 26 lettres : grande lettre, nom prononcé (« bé », « èl »…) ; « Réciter l'alphabet ». |
| **Les syllabes** | Choisit une consonne (b d f j k l m n p r s t v z ch), puis une des 5 syllabes (ba bé bi bo bu) : la syllabe s'affiche en deux couleurs et se lit. « Lire la ligne », « Au hasard ». |
| **Les mots** | 18 mots lisibles avec ces seules syllabes (papa, bébé, vélo, vidéo, karaté…), avec image, découpage en syllabes cliquables et lecture « syllabe par syllabe ». |
| **Écrire** | Recopie un modèle (voyelles, lignes de syllabes, mots) dans un cadre de tracé au doigt ou à la souris. |
| **Dictée** | Écoute une syllabe ou un mot, l'écrit au clavier ; correction (majuscules et espaces ignorés) ; « Voir la réponse ». |
| **Quelle syllabe ?** | Écoute une syllabe, touche la bonne parmi trois. Niveau facile (syllabes très différentes) ou difficile (même consonne, voyelles différentes). |
| **Dans l'ordre** | Remet dans l'ordre les syllabes d'un mot (image en indice). |

Les étoiles ne sont données que pour une réussite vérifiée (dictée et jeux). Le tracé de l'interface **Écrire** n'est pas corrigé par l'application : c'est l'apprenant (ou l'animateur) qui juge, donc aucune étoile n'y est attribuée.

## Utilisation
1. **Fichier → Importer** dans le Studio, sélectionner le fichier.
2. Passer en **Aperçu** (ou en mode Application), cliquer sur une activité.
3. La voix utilise la commande `dire` (catégorie « Audio », voix du navigateur/système, en français, vitesse 0,8). Les navigateurs exigent un premier clic avant de parler.

## Adapter le contenu
Le contenu pédagogique est en tête de `scripts/build-alphabetisation-example.mjs` : `CONSONNES`, `VOYELLES`, `MOTS` (mot, découpage, image), `ALPHABET`, `MODELES` (écriture), `DICTEE`. Modifiez, puis :
```
node scripts/build-alphabetisation-example.mjs
```
Pour une autre langue, remplacez ces listes (et le code de langue `"fr-FR"` des appels `dire`, constante `VITESSE_VOIX` voisine). Les sons c/g (doux ou durs), qu, gu, ou, on, an, in… ne sont volontairement pas inclus : ce sont les leçons suivantes.

## Limites (non masquées)
- **Application Flutter exportée : la voix n'y fonctionne pas encore.** Le port Dart des commandes Audio (`dire`, `dire-arreter`) n'est pas fait (voir `RELEASE_NOTES_v0.7.298_audio.md`) ; l'aperçu du Studio est la cible validée. Le reste (navigation, listes, jeux, étoiles) utilise des commandes déjà portées.
- Le cadre de tracé (composant SignaturePad) n'est géré que par le Studio ; il n'a pas d'équivalent Flutter pour l'instant. La dictée au clavier fonctionne partout.
- Le rendu sonore n'a pas pu être écouté ici : la logique est testée avec un hôte simulé (`studio/tests/example-alphabetisation.test.ts`, 12 tests : parcours de chaque interface, jeux, étoiles, voix), pas dans un navigateur. La qualité de la prononciation (surtout des syllabes isolées) dépend de la voix française installée.
- Les images des mots sont des emojis : leur aspect dépend du système.
- Aucune progression par apprenant : un seul compteur d'étoiles par installation.
