# BERKIOS GRAPHIC v0.7.5 — Lecture/écriture de fichiers dans le runtime desktop

## Ajouts
- Ajout au pont sécurisé Electron de `readDataFile()` pour ouvrir un fichier texte, JSON ou CSV via la boîte de dialogue native.
- Ajout de `writeDataFile(name, content, format)` pour enregistrer du texte en JSON, CSV ou TXT via « Enregistrer sous ».
- Encodage UTF-8, extensions proposées, noms de fichiers nettoyés et retours explicites en cas d’annulation ou d’erreur.
- Limite de 10 Mio pour les fichiers de données lus ou écrits afin d’éviter les charges mémoire excessives.
- API typée ajoutée au Studio ; les fonctions sont disponibles sur `window.berkiosDesktop` dans la version desktop Electron.

## Limites
- Les API natives ne sont disponibles que dans l’application desktop Electron, pas dans un navigateur web standard.
- Cette version expose le service sécurisé au runtime ; les commandes doivent être appelées par les actions des composants/application. Aucun accès arbitraire au système de fichiers n’est exposé.
- Les tests de build de production doivent être exécutés dans un environnement avec les dépendances npm installées.
