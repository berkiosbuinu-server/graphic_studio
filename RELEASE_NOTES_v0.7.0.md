# BERKIOS GRAPHIC v0.7.0 — Berkios Engine et choix du dossier de sortie

## Nouveautés

- **Berkios Engine (Windows)** : second moteur de génération, à côté de Flutter. Il n’y a aucune compilation : un hôte précompilé et le lecteur BERKIOS sont assemblés avec le projet. Voir `bridge/engines/README.md`.
- **Fenêtre de génération** : les boutons *Windows · EXE*, *Android · APK*, *Android · AAB* demandent le moteur et le dossier de sortie (bouton *Parcourir…* → boîte de dialogue native ouverte par le Bridge). Le dernier choix est mémorisé. Après le build : *Ouvrir le dossier*.
- **Mode lecteur** du Studio : l’application du projet s’affiche seule, plein cadre ; Échap ne la ferme pas ; aucune sauvegarde automatique.
- **Bridge 0.5.0** : routes `/api/pick-folder`, `/api/validate-output`, `/api/open-folder` ; `/api/generate` accepte `engine` et `outputDir` ; `/health` décrit l’état des deux moteurs.
- Chaque génération crée un **sous-dossier neuf** ; les chemins ouverts dans l’explorateur sont limités à ceux choisis ou produits pendant la session du Bridge.

## Vérification

- Bridge : 51 tests réussis (assemblage, icônes, sélecteur, validation de dossier, serveur de bout en bout avec hôte simulé).
- Studio : 106 tests réussis, vérification TypeScript réussie.
- Navigateur (Chromium) : le lecteur affiche l’exemple « Gestion de stock » seul et plein cadre ; la fenêtre de génération pilote le vrai Bridge et crée le dossier choisi.

## Limites — à valider sur votre PC

- **Non exécuté ici** : l’environnement de préparation est Linux, sans Windows ni accès au registre npm. L’EXE réellement lancé, l’installation d’Electron par npm, `rcedit`, Inno Setup et la boîte de dialogue Windows n’ont donc pas été testés en conditions réelles. Le premier build sur Windows télécharge Electron (~150 Mo) et compile le Studio (`npm run build`).
- Android avec Berkios Engine : prévu (APK modèle + `apksigner`/`bundletool`). Utiliser Flutter en attendant.
- Résultat Windows = dossier d’application + installateur (pas un `.exe` unique) ; EXE non signé.
- Hôte natif Rust : étape suivante.
