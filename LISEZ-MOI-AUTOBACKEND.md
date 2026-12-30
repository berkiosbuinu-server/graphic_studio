# Studio — AutoBackend (basé sur la v0.7.330)

Copiez le contenu de ce dossier par-dessus votre arbre source (6 fichiers + 1 test). Fichiers modifiés : `studio/src/main.ts`, `hosting-page.ts`, `model/project.ts` ; nouveaux : `autobackend.ts`, `autobackend-view.ts`, `autobackend.css`, `tests/autobackend.test.ts`.

* Nouvelle application « client-serveur » → s'ouvre l'assistant : Serveur (nom, identifiant, PostgreSQL ; MySQL/MongoDB « bientôt ») → Application (personnelle/entreprise : nb d'utilisateurs ; SaaS : nb de clients ; tarif fixe, mensuel/annuel) → Données (modèles du projet) → Mode (direct / hors ligne d'abord / double mode + connection_manager) → Paiement (demande b<N>, validée dans la console).
* Déploiements → Hébergement : onglet « Serveur AutoBackend » (statut, renouvellement, publication des modèles, mode, clés d'API, utilisateurs/clients, suppression). Dans un projet client-serveur, les onglets « Applications », « Déployer » et « Sites » sont masqués : l'hébergement passe uniquement par AutoBackend.
* Le projet ne stocke que l'identifiant du serveur et ses réglages (jamais de clé d'API).
* Nécessite le paquet serveur `autobackend.tar.gz` installé sur le VPS.
