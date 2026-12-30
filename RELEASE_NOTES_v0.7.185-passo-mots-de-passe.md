# Berkios v0.7.185 — bibliothèque Passo

- Ajout de la bibliothèque `@berkios/passo` pour le hachage salé et la vérification des mots de passe.
- Algorithmes proposés : Argon2id (choix recommandé), bcrypt (compatibilité) et PBKDF2-HMAC-SHA256/SHA512.
- Enregistrement de 11 commandes Passo exécutables dans le Bridge et le registre système du compilateur.
- Ajout de la permission dédiée `security.password` aux contrats de commandes.
- Tests de hachage PBKDF2, vérification correcte/incorrecte, format d'empreinte et catalogue de commandes.
- Les commandes Argon2id et bcrypt nécessitent l'installation des dépendances de la bibliothèque Passo.
