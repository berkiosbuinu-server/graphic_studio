# Déploiements : plateformes cibles et paramètres de build en listes déroulantes

- **Plateformes cibles** : un combobox « Plateformes ▾ » dans le groupe **Génération et paquets** (cases à cocher dans la liste, résumé sur le bouton, ex. « Windows, Android +1 »). Au moins une plateforme reste obligatoire.
- **Paramètres de build** : un second combobox « Build ▾ » dans le même groupe. Il contient le mode (options Debug / Profile / Release), la version Android, le numéro de build et les cases APK séparés, Obfuscation Dart, Nettoyer avant compilation. Le résumé du bouton affiche ex. « Release 1.0.1 (3) ».
- Les groupes « Plateformes cibles » et « Paramètres de build » sont supprimés : le ruban Déploiements gagne environ 860 px de largeur.
- Fermeture de la liste : clic ailleurs, touche Échap, défilement ou redimensionnement.

Fichiers : `studio/src/main.ts`, `studio/src/style.css`, `studio/src/ribbon-compact.css`.
Les identifiants (`deploy-build-name`, `deploy-split-abi`, etc.) et le stockage local sont inchangés ; seul le choix du mode utilise désormais des boutons radio (`data-deploy-mode`).
