# Passo dans Berkios

Passo fournit le hachage de mots de passe (PBKDF2-HMAC-SHA256, 600 000 itérations, sel de 16 octets, comparaison en temps constant) et un magasin de comptes/sessions SQLite, tout en Node.js natif (≥ 22), sans dépendance.

**Intégration :** Passo est une bibliothèque *native*. Ses 15 commandes sont enregistrées dans le Bridge et dans le registre système du compilateur (permission `security.password`). Elle n'est volontairement **pas** une bibliothèque `.bkl` : le format `.bkl` ne permet que des macros sur les commandes intégrées et ne peut pas appeler du code natif.

Voir `passo/COMMANDES.md` (commandes), `passo/README.md` (API JavaScript), `passo/GUIDE-AUTHENTIFICATION.md` et `passo/INSTALLATION-WINDOWS-LINUX.md`.

**Non validé** : la compilation Studio/Flutter complète n'a pas été exécutée ; les commandes Passo sont disponibles côté Bridge (`desktop`/`server`), pas dans l'application Flutter générée.
