# Validation BERKIOS SETUP 3.0.0

## Vérifications prévues et exécutées localement
- Analyse syntaxique Python de tous les scripts.
- Aide du client de publication de fiches.
- Migration/création SQLite et tables store_listings.
- Tests API : soumission en attente, catalogue masqué avant approbation, liste de modération, approbation, visibilité publique, filtre catégorie, détail de fiche.
- Intégrité ZIP.

## Non couvert
- Déploiement internet, TLS, DNS, sauvegardes et montée en charge.
- Analyse anti-malware réelle des binaires.
- Paiement, comptes éditeurs individuels et vérification juridique des éditeurs.
- Audit de sécurité indépendant.
- Tests de téléchargement avec Setup.exe signé réel et packages générés par le compilateur Rust.

## Recette avant ouverture publique
1. Configurer des secrets forts et différents pour éditeurs et modérateurs.
2. Déployer derrière HTTPS et limiter les tailles d'upload.
3. Vérifier chaque fiche, le publisher, le lien de confidentialité et l'installateur.
4. Signer les Setup.exe avec Authenticode.
5. Mettre en place sauvegardes, journalisation, politique de retrait et signalement.
