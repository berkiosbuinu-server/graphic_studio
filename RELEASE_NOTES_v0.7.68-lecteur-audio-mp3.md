# BERKIOS GRAPHIC v0.7.68 — Lecteur audio MP3 (commande `audio`)

## BERKIOS CODE
- Commande `audio` (alias `son`) : `jouer`, `pause`, `basculer`, `arreter`, `volume N|+N|-N`, `position S`, `avancer S`, `reculer S`, `source "Cible"`, `boucle oui|non` (et équivalents anglais play, toggle, stop, seek, forward, back, loop).
- Lecture de l'état : `{audio.temps}`, `{audio.duree}`, `{audio.progression}`, `{audio.etat}`, `{audio.volume}`, `{audio.titre}` (utilisables dans `set`, `message`, `si`).
- `audio source` accepte un sélecteur de fichier (le fichier MP3 n'est pas limité à 1 Mo : il n'est pas stocké comme pièce jointe), une URL ou un composant contenant une URL / `data:`.
- Le lecteur est arrêté et libéré en quittant l'aperçu.

## Exemple : `examples/lecteur-audio-mp3.berkios.json`
Boutons Lecture / Pause / Arrêt / −10 s / +10 s / Volume − / Volume +, barre de progression et temps rafraîchis toutes les 250 ms, choix d'un fichier MP3, Espace = lecture⇄pause. Morceau MP3 de démonstration (16 s, généré pour l'exemple) intégré dans un composant masqué `morceau_demo`.

## Tests
`component-script.test.ts` : 13 tests. Vérifié dans Chromium : lecture, pause, arrêt, ±10 s, volume, barre d'espace, choix de fichier.

## Limites
Aperçu du Studio uniquement (pas de runtime Flutter). Les 7 échecs préexistants (v0.7.65) sont inchangés.
