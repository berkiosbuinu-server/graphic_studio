# v0.7.118 — Onglets, onglets verticaux, fenêtre modale, boîte de confirmation

Les quatre composants passent de « aperçu » à « prêt » (Studio + application Flutter générée).

- **Conteneur à onglets / Panneau d'onglets verticaux** : un onglet par ligne « Titre | Contenu », onglet par défaut, clic + flèches/Début/Fin, événement `change`.
- **Fenêtre modale** : titre, contenu, bouton Fermer ; fermée par défaut en aperçu, ouverte par « Afficher / Masquer / Basculer un composant », ou « Ouverte au démarrage » ; voile sombre, Échap ferme ; événement `blur` à la fermeture.
- **Boîte de confirmation** : message, libellés Confirmer / Annuler ; `submit` = confirmé, `blur` = annulé.
- **Hébergement** : propriété « Hébergé dans » (+ onglet) sur n'importe quel composant ; il n'apparaît que si l'onglet est actif ou la fenêtre ouverte, et passe au-dessus du voile.
- Nouveaux champs projet : `activeTab`, `dialogOpen`, `hostId`, `hostTab` (aussi exportés vers Flutter).
