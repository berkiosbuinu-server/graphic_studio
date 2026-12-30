# BERKIOS GRAPHIC v0.7.6 — Actions de fichiers reliées aux composants

## Modifications
- L’action **Lire un fichier local** utilise maintenant la boîte de dialogue native Electron dans l’application desktop, puis place le contenu dans le composant cible configuré dans l’inspecteur.
- L’action **Écrire / exporter un fichier** utilise la boîte de dialogue native « Enregistrer sous » d’Electron en version desktop, avec le nom et le format choisis (JSON, CSV ou TXT).
- Le navigateur conserve le comportement de secours : sélecteur de fichier pour la lecture et téléchargement pour l’export.
- Les annulations de dialogue ne sont pas signalées comme des erreurs ; les erreurs de lecture/enregistrement sont présentées dans l’interface.

## Vérifications
- Test statique ajouté pour vérifier que les deux actions du runtime appellent bien les API du pont desktop.
- Le build TypeScript/Vite doit être exécuté avec les dépendances npm installées (`npm --prefix studio ci`, puis `npm --prefix studio run build`).
