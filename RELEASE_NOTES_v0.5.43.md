# BERKIOS GRAPHIC v0.5.43 — Déploiements unifiés

## Améliorations

- Toutes les options de génération et de compilation sont désormais regroupées dans l’onglet **Déploiements**.
- Les plateformes cibles sont sélectionnables depuis cet onglet.
- Choix du format de sortie Windows EXE, Android APK ou Android AAB.
- Paramètres de compilation Flutter : Debug, Profile, Release et nettoyage préalable.
- Le texte technique qui associait le mode Excel aux cibles natives et mentionnait les SDK directement dans le panneau Projet a été supprimé.
- Le Bridge valide les paramètres reçus et exécute la commande Flutter correspondant au mode choisi. L’installateur Windows est généré uniquement pour Release.

## Limites connues

La compilation native reste limitée aux cibles Windows et Android exposées par le Bridge. macOS, Linux et iOS peuvent être déclarés comme cibles de projet, mais leur compilation n’est pas proposée tant que les chaînes de build correspondantes ne sont pas implémentées et testées.
