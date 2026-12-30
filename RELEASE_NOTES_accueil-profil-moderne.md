# BERKIOS GRAPHIC Studio — Accueil et page Profil / Connexion modernisés

## Accueil
- Réécriture complète (`studio/src/welcome.ts`, `studio/src/home-account.css`) : en-tête collant, héros, trois cartes de mode (Excel, autonome, Core/Code), actions rapides, et **reprise des trois derniers projets** enregistrés.
- Le bouton **« Sources de données »** est retiré de l'accueil : il reste dans l'onglet *Sources de données* du ruban.
- Responsive de 360 px à grand écran (grilles auto-ajustées, en-tête compact sur mobile), thème clair/sombre et palettes du Studio, `prefers-reduced-motion` respecté.
- Le chip de compte en haut à droite affiche l'avatar, l'e-mail et l'offre, ou « Se connecter ».
- La version affichée suit désormais `STUDIO_VERSION` (elle indiquait encore v0.7.109).

## Page Profil / Connexion
- Vraie page plein écran (routes `#/connexion` et `#/profil`) à la place de la fenêtre modale.
- **Visiteur** : panneau de marque + carte à onglets *Connexion / Créer un compte*, validation en ligne, afficher/masquer le mot de passe, jauge de robustesse, états de chargement, messages d'erreur clairs.
- **Connecté** : carte de profil (avatar, e-mail, téléphone, ancienneté, offre, état en ligne/hors ligne), abonnement (statut, expiration, jours restants, période de grâce, machine liée), activation de licence, comparatif des offres Free / Pro / Premium.
- Session expirée : détectée (401) et renvoyée vers la connexion ; sans réseau, le dernier état connu est utilisé avec un bandeau « hors ligne ».
- Échap ferme la page seulement si l'utilisateur est connecté (la connexion reste obligatoire).

## Serveur
- L'adresse **https://api.berkios.online** est une constante interne (`studio/src/account.ts`). Le champ « Adresse du backend VPS » est supprimé : l'utilisateur ne la voit ni ne la saisit. L'ancien réglage local est purgé au démarrage.
- Pour le développement : `VITE_BERKIOS_API_URL=http://127.0.0.1:8787 npm run dev`.
- Le backend doit autoriser l'origine du Studio : voir `backend/.env.example` (`BERKIOS_CORS_ORIGINS`).

## Tests
- `studio/tests/account.test.ts` (10 tests) : URL interne, absence du champ backend et du bouton Sources, connexion, inscription, erreurs réseau/serveur/client, session expirée, déconnexion hors ligne, licence, validations.
- Suite Studio : 542 tests réussis, 0 échec. `tsc --noEmit` : seules les deux déclarations d'import CSS manquent dans l'environnement de vérification (vite/client non installé).
- Rendu vérifié dans Chromium (1366, 820 et 390 px, clair et sombre) avec une API simulée.
