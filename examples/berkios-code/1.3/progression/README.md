# Atelier de progression — les 12 styles de barre

`atelier-progression.berkios.json` : application de 4 interfaces, reliée par une barre de navigation (`aller "…"`), qui met en scène les styles de la barre de progression.

| Interface | Ce qu'elle montre |
|---|---|
| **Galerie** | Les 12 styles pilotés par une seule valeur qui avance (lecture/pause, −10, +10, remise à 0, vitesse ×1/×2/×4). |
| **Chargements** | Les 12 styles en mode **indéterminé** (durée inconnue) : serpent Play Store, horloge qui tourne, jauge qui balaye… |
| **Installation** | Simulation façon **Google Play Store** : connexion (anneau serpent indéterminé) → téléchargement (anneau + barre Play Store en %, Mo) → vérification → installation (vague) ; un stepper à 4 étapes suit l'avancement. |
| **Minuteur** | Décompte 10/30/60 s : **horloge** (secteur + aiguille), anneau et 20 segments synchronisés, pause, bip final. |

## Utilisation
**Fichier → Importer** dans le Studio, puis **Aperçu**. Pour utiliser un style dans votre projet : ajouter une *Barre de progression*, puis propriétés → **Style de la barre**. Le code ne change pas : `set "barre" "60"`.

## Comment ça marche
Chaque style est une barre de progression avec `progressStyle` (`clock`, `snake`, `playstore`…), optionnellement `progressColor` et `progressCount`. Le code ne pilote que la valeur (0–100). Le mode indéterminé est une propriété fixe : pour passer de « attente » à « pourcentage » (installation), l'exemple superpose deux composants et les affiche/masque (`show`/`hide`).
Régénération : `node scripts/build-progression-example.mjs`.

## Limites (non masquées)
- Testé par simulation (`studio/tests/example-progression.test.ts`) et par rendu Chromium des styles ; l'aspect dans le Studio ouvert reste à valider.
- Flutter : widget `berkios_progress.dart` non compilé ici ; lancer `flutter analyze`.
- Les minuteries des interfaces quittées ne sont pas testées ici ; chaque interface a ses propres variables.
