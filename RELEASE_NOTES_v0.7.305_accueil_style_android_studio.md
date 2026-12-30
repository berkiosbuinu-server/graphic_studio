# Accueil façon Android Studio, pied du Studio et onglet Design

- **Accueil obligatoire** : l'écran d'accueil s'ouvre à chaque démarrage du Studio (redémarrage, rechargement, restauration de session…), quoi qu'on ait fait avant. Le mécanisme « accueil fermé » mémorisé a été supprimé.
- **Accueil redessiné** : barre latérale à gauche avec les modes de programmation (Excel, autonome, client-serveur, Core/Code) et le compte ; à droite, actions (nouveau projet vierge, ouvrir un projet, ouvrir un dossier, importer, importer Excel) et liste des projets récents avec recherche.
- **Barre de titre** : le logo « BERKIOS GRAPHIC » est retiré (déjà dans la barre de titre de la fenêtre) ; le bouton Berkios AI reste à droite de « Profil ».
- **Pied du Studio** : « ✓ Aucune modification en attente » / « ● Modifications non exportées » passe dans un pied de page, avec le mode du projet et la version.
- **Ruban** : nouvel onglet **Design** (thème de l'application, aperçu mobile/tablette/bureau, bibliothèques d'icônes, styles de composants, thème et langue du Studio).
- **Ruban** : nouvel onglet **Aide** qui affiche la documentation `https://docs.berkios.online` dans le Studio (volet intégré, pas de nouvel onglet de navigateur). Le ruban Aide propose Documentation (accueil), Recharger, Navigateur (ouvre la page dans le navigateur) et Retour à l'édition. Hors ligne ou si le site tarde à répondre, un message l'indique. L'onglet Aide n'est pas restauré au démarrage du Studio.
- **Version unique** : Studio (pied de page), `studio/package.json`, Bridge, README et manifeste Office sont tous en 0.7.305, comme `VERSION.txt`. `node scripts/sync-version.mjs` les réaligne ; `node scripts/check-consistency.mjs` vérifie.
- **Application de bureau (Tauri)** : la politique CSP autorise l'affichage de `https://docs.berkios.online` dans un cadre (`frame-src`).
- **À savoir** : si le serveur de documentation interdit l'affichage en cadre (en-tête `X-Frame-Options` ou `frame-ancestors`), il faut l'autoriser pour l'origine du Studio ; le bouton « Navigateur » reste disponible en secours.
