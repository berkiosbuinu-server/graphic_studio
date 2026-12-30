# BERKIOS GRAPHIC — Catégorie « Audio » (20 commandes BERKIOS CODE) et regroupement de `dire` et `bip`

## Harmonisation
- **`dire`** (synthèse vocale) était rattachée à « Classeur Excel » et exigeait un classeur importé. Elle est désormais dans **« Audio »** et fonctionne dans n'importe quel projet. Dans un projet issu de l'import Excel sans hôte sonore (moteur `excel_engine`), elle retombe sur l'ancien chemin `app.speak` : rien ne change pour ces projets. Son identifiant interne passe de `xl-speak` à `aud-speak` ; ses noms (`dire`, `speak`) sont inchangés.
- **`bip`** passe de « Système » à « Audio » (noms et comportement inchangés ; il suit maintenant `volume-son`).
- La lecture de fichiers utilise le **lecteur unique de la commande `audio`** (alias `son`) : `son-jouer` et `audio jouer` se coupent l'un l'autre, et `audio.temps`, `audio.etat`, `audio.volume` reflètent aussi ce que lancent les nouvelles commandes. `audio` reste la commande « tout-en-un » sur une ligne ; les commandes `son-*` ajoutent des résultats numériques exploitables dans un calcul.
- `formation/08-cent-nouvelles-commandes.md` régénérée (607 commandes).

## Les 20 commandes
| Famille | Commandes |
|---|---|
| Parole | `dire` (+ langue, vitesse) `dire-arreter` `dire-en-cours` `voix-liste` `voix-choisir` |
| Notes et mélodies | `bip` `note-jouer` `melodie-jouer` `note-frequence` |
| Lecteur de sons | `son-jouer` `son-pause` `son-reprendre` `son-arreter` `son-aller-a` `son-position` `son-duree` `son-boucle` `son-etat` |
| Général | `volume-son` `sons-arreter` |

Alias anglais : `speak`, `speak-stop`, `speaking`, `voice-list`, `voice-set`, `beep`, `note-play`, `melody-play`, `note-frequency`, `sound-play`, `sound-pause`, `sound-resume`, `sound-stop`, `sound-seek`, `sound-position`, `sound-duration`, `sound-loop`, `sound-state`, `audio-volume`, `audio-stop-all`.

## Notes et mélodies
- Noms de notes français (`do ré mi fa sol la si`) ou anglais (`C D E F G A B`), altérations `#` et `b`, octave 4 par défaut : `La4` = `A4` = 440 Hz, `do#3`, `Sib5`. Une fréquence en hertz (20 à 20 000) est aussi acceptée.
- Mélodie : `melodie-jouer "do4:200, re4:200, silence:100, mi4:400" carre` (250 ms par défaut ; 256 notes et 60 s au plus). Formes : `sinus`, `carre`, `triangle`, `dent-de-scie`.
- `note-frequence "$f" "La4"` est un calcul pur (aucun son requis).

```text
quand clic
  volume-son 60
  dire "Bienvenue" "fr-FR" 1.1
  melodie-jouer "do4:150, mi4:150, sol4:300"
  son-jouer "https://exemple.org/alarme.mp3" vrai
  son-position "$t"
```

## Réalisation
- `studio/src/model/audio-engine.ts` : moteur pur (notes, fréquences, mélodies, formes d'onde, volume).
- `ScriptHost.sound(action, args)` (nouveau, optionnel) ; implémentation dans `studio/src/main.ts` (Web Audio, `speechSynthesis`, lecteur partagé).
- Les notes ont une attaque et un relâchement de 5 ms (pas de claquement).

## Vérification
- `studio/tests/audio-commands.test.ts` (12 tests) : fréquences (La4 = 440, équivalences Sol# = La♭, FR/EN), mélodies et limites, hôte simulé (actions et arguments), repli de `dire` sur le classeur, erreurs, exécution des 20 commandes en FR et EN.
- Suite Studio : 1206 réussis ; les 11 échecs sont ceux de l'archive d'origine. `tsc --noEmit` : mêmes erreurs préexistantes qu'avant (aucune nouvelle).

## Limites explicites
- **Port Dart non fait** : les commandes marchent dans l'aperçu du Studio ; dans l'application Flutter, `dire` garde son comportement actuel (table Dart non régénérée) et les autres commandes audio ne sont pas disponibles.
- Le rendu sonore (Web Audio, synthèse vocale, lecture) n'a pas pu être écouté ici : la logique est testée avec un hôte simulé, pas dans un navigateur. Les voix disponibles dépendent du navigateur et du système.
- Les navigateurs exigent un geste de l'utilisateur (clic) avant de jouer du son : lancez les commandes depuis un événement `quand clic`.
- `volume-son` est un volume de session, non enregistré dans le projet.
