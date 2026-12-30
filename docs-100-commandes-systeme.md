# Catalogue proposé — 100 commandes système BERKIOS CODE

Ce catalogue spécifie 100 commandes système. Une première tranche est maintenant implémentée dans le Bridge local via `POST /api/system/execute` (jeton Bearer obligatoire), sans exécution arbitraire du shell. Les commandes non listées dans `SYSTEM_COMMANDS` restent désactivées et retournent HTTP 501.

**Implémentées :** commandes 1–15 (fichiers/dossiers), 31–39, 41–45 (informations système en lecture seule ; l'écriture de variables, n° 40, reste désactivée), 28 (validation de ligne de commande, sans exécution), 43 (démarrage), 46–55 et 57–60 (réseau, sauf le certificat n° 56), 86 (identifiant de session), 91 (vérification d'une permission), 93–100 (hachage, Base64, secrets, chemins). Les commandes réseau exigent des permissions dédiées (`network.read`, `network.write`, `network.download`, `network.info`) et refusent par défaut les adresses locales et privées. La lecture de variables sensibles est bloquée. Les opérations fichiers sont confinées au workspace `BERKIOS_SYSTEM_WORKSPACE` ou, par défaut, `bridge/output/system-workspace`.

Les commandes nécessitant des autorisations OS supplémentaires (lancement/arrêt de processus, notifications, captures, contrôle des fenêtres, session, presse-papiers natif, etc.) restent en attente d’un adaptateur natif et de tests dédiés. Cette première tranche ne signifie donc pas que les 100 commandes sont actives sur toutes les plateformes.

## Contrat de sécurité

- Opérations fichiers confinées au répertoire de travail autorisé ou à un dossier explicitement autorisé par l’utilisateur.
- Pas d’exécution shell arbitraire ; processus et applications passent par une liste blanche et une API native contrôlée.
- Permissions demandées au moment nécessaire ; pas de collecte cachée d’informations de la machine.
- Chaque commande doit avoir un test TypeScript, un test du bridge natif et un test de non-disponibilité Web.

## Fichiers et dossiers

1. `disque-existe` — implémentée dans le Bridge local (workspace confiné).
2. `disque-type` — implémentée dans le Bridge local (workspace confiné).
3. `disque-taille` — implémentée dans le Bridge local (workspace confiné).
4. `disque-copier` — implémentée dans le Bridge local (workspace confiné).
5. `disque-deplacer` — implémentée dans le Bridge local (workspace confiné).
6. `disque-renommer` — implémentée dans le Bridge local (workspace confiné).
7. `disque-supprimer-fichier` — implémentée dans le Bridge local (workspace confiné).
8. `disque-lire-lignes` — implémentée dans le Bridge local (workspace confiné).
9. `disque-ecrire-lignes` — implémentée dans le Bridge local (workspace confiné).
10. `disque-ajouter-texte` — implémentée dans le Bridge local (workspace confiné).
11. `disque-rechercher` — implémentée dans le Bridge local (workspace confiné).
12. `disque-filtrer-extension` — implémentée dans le Bridge local (workspace confiné).
13. `disque-compter-fichiers` — implémentée dans le Bridge local (workspace confiné).
14. `disque-creer-fichier` — implémentée dans le Bridge local (workspace confiné).
15. `disque-vider-fichier` — implémentée dans le Bridge local (workspace confiné).
## Processus et applications

16. `application-ouvrir` — contrat à implémenter et tester dans le runtime natif.
17. `application-fermer` — contrat à implémenter et tester dans le runtime natif.
18. `application-est-ouverte` — contrat à implémenter et tester dans le runtime natif.
19. `processus-lister` — contrat à implémenter et tester dans le runtime natif.
20. `processus-rechercher` — contrat à implémenter et tester dans le runtime natif.
21. `processus-compter` — contrat à implémenter et tester dans le runtime natif.
22. `processus-attendre` — contrat à implémenter et tester dans le runtime natif.
23. `processus-code-retour` — contrat à implémenter et tester dans le runtime natif.
24. `processus-demarrer-tache` — contrat à implémenter et tester dans le runtime natif.
25. `processus-arreter-tache` — contrat à implémenter et tester dans le runtime natif.
26. `terminal-ouvrir` — contrat à implémenter et tester dans le runtime natif.
27. `terminal-copier-commande` — contrat à implémenter et tester dans le runtime natif.
28. `terminal-valider-commande` — implémentée dans le Bridge local (v0.7.137).
29. `application-chemin` — contrat à implémenter et tester dans le runtime natif.
30. `application-version` — contrat à implémenter et tester dans le runtime natif.
## Système et environnement

31. `systeme-nom` — implémentée dans le Bridge local.
32. `systeme-version` — implémentée dans le Bridge local.
33. `systeme-architecture` — implémentée dans le Bridge local.
34. `systeme-utilisateur` — implémentée dans le Bridge local.
35. `systeme-langue` — implémentée dans le Bridge local.
36. `systeme-fuseau-horaire` — implémentée dans le Bridge local.
37. `systeme-repertoire` — implémentée dans le Bridge local.
38. `systeme-temporaire` — implémentée dans le Bridge local.
39. `systeme-variable-lire` — implémentée dans le Bridge local (lecture seule, variables sensibles bloquées).
40. `systeme-variable-ecrire` — contrat à implémenter et tester dans le runtime natif.
41. `systeme-memoire` — implémentée dans le Bridge local.
42. `systeme-processeurs` — implémentée dans le Bridge local.
43. `systeme-demarrage` — implémentée dans le Bridge local (v0.7.137).
44. `systeme-uptime` — implémentée dans le Bridge local.
45. `systeme-date-heure` — implémentée dans le Bridge local.
## Réseau

46. `reseau-connecte` — implémentée dans le Bridge local (v0.7.137, permission réseau explicite).
47. `reseau-url-accessible` — implémentée dans le Bridge local (v0.7.137, permission réseau explicite).
48. `reseau-latence` — implémentée dans le Bridge local (v0.7.137, permission réseau explicite).
49. `reseau-ip-locale` — implémentée dans le Bridge local (v0.7.137, permission réseau explicite).
50. `reseau-nom-hote` — implémentée dans le Bridge local (v0.7.137, permission réseau explicite).
51. `reseau-dns-resoudre` — implémentée dans le Bridge local (v0.7.137, permission réseau explicite).
52. `reseau-http-get` — implémentée dans le Bridge local (v0.7.137, permission réseau explicite).
53. `reseau-http-post` — implémentée dans le Bridge local (v0.7.137, permission réseau explicite).
54. `reseau-telecharger` — implémentée dans le Bridge local (v0.7.137, permission réseau explicite).
55. `reseau-entetes` — implémentée dans le Bridge local (v0.7.137, permission réseau explicite).
56. `reseau-certificat` — contrat à implémenter et tester dans le runtime natif.
57. `reseau-port-verifier` — implémentée dans le Bridge local (v0.7.137, permission réseau explicite).
58. `reseau-interface-lister` — implémentée dans le Bridge local (v0.7.137, permission réseau explicite).
59. `reseau-proxy-lire` — implémentée dans le Bridge local (v0.7.137, permission réseau explicite).
60. `reseau-statut` — implémentée dans le Bridge local (v0.7.137, permission réseau explicite).
## Presse-papiers et notifications

61. `presse-papiers-lire` — contrat à implémenter et tester dans le runtime natif.
62. `presse-papiers-ecrire` — contrat à implémenter et tester dans le runtime natif.
63. `presse-papiers-vider` — contrat à implémenter et tester dans le runtime natif.
64. `notification-envoyer` — contrat à implémenter et tester dans le runtime natif.
65. `notification-planifier` — contrat à implémenter et tester dans le runtime natif.
66. `notification-annuler` — contrat à implémenter et tester dans le runtime natif.
67. `son-jouer` — contrat à implémenter et tester dans le runtime natif.
68. `son-arreter` — contrat à implémenter et tester dans le runtime natif.
69. `capture-ecran` — contrat à implémenter et tester dans le runtime natif.
70. `capture-fenetre` — contrat à implémenter et tester dans le runtime natif.
71. `impression-apercu` — contrat à implémenter et tester dans le runtime natif.
72. `impression-pdf` — contrat à implémenter et tester dans le runtime natif.
73. `dialogue-ouvrir-fichier` — contrat à implémenter et tester dans le runtime natif.
74. `dialogue-enregistrer-fichier` — contrat à implémenter et tester dans le runtime natif.
75. `dialogue-choisir-dossier` — contrat à implémenter et tester dans le runtime natif.
## Session et fenêtres

76. `fenetre-titre` — contrat à implémenter et tester dans le runtime natif.
77. `fenetre-largeur` — contrat à implémenter et tester dans le runtime natif.
78. `fenetre-hauteur` — contrat à implémenter et tester dans le runtime natif.
79. `fenetre-maximiser` — contrat à implémenter et tester dans le runtime natif.
80. `fenetre-restaurer` — contrat à implémenter et tester dans le runtime natif.
81. `fenetre-minimiser` — contrat à implémenter et tester dans le runtime natif.
82. `fenetre-fermer` — contrat à implémenter et tester dans le runtime natif.
83. `fenetre-plein-ecran` — contrat à implémenter et tester dans le runtime natif.
84. `fenetre-toujours-dessus` — contrat à implémenter et tester dans le runtime natif.
85. `fenetre-positionner` — contrat à implémenter et tester dans le runtime natif.
86. `session-id` — implémentée dans le Bridge local (v0.7.137).
87. `session-utilisateur` — contrat à implémenter et tester dans le runtime natif.
88. `session-verrouillee` — contrat à implémenter et tester dans le runtime natif.
89. `session-deconnecter` — contrat à implémenter et tester dans le runtime natif.
90. `session-confirmer-sortie` — contrat à implémenter et tester dans le runtime natif.
## Sécurité et permissions

91. `permission-verifier` — implémentée dans le Bridge local (v0.7.137).
92. `permission-demander` — contrat à implémenter et tester dans le runtime natif.
93. `fichier-hachage` — implémentée dans le Bridge local.
94. `fichier-checksum` — implémentée dans le Bridge local.
95. `chaine-encoder-base64` — implémentée dans le Bridge local.
96. `chaine-decoder-base64` — implémentée dans le Bridge local.
97. `secret-generer` — implémentée dans le Bridge local.
98. `secret-masquer` — implémentée dans le Bridge local (v0.7.137).
99. `chemin-normaliser` — implémentée dans le Bridge local.
100. `chemin-securise` — implémentée dans le Bridge local.

## Extension v0.7.137 — 31 commandes complémentaires (hors numérotation)

Ces commandes complètent les domaines ci-dessus ; elles sont toutes implémentées dans le Bridge local, décrites dans le registre en quatre langues et protégées par permission.

- **Système (7)** : `systeme-plateforme`, `systeme-modele-processeur`, `systeme-charge`, `systeme-memoire-utilisee`, `systeme-pid`, `systeme-version-runtime`, `systeme-separateur-chemin`.
- **Sécurité et génération (4)** : `chaine-hachage` (sha256/384/512), `chaine-hmac`, `uuid-generer`, `nombre-aleatoire-securise`.
- **Données (4)** : `chaine-encoder-hex`, `chaine-decoder-hex`, `chaine-encoder-url`, `chaine-decoder-url`.
- **Fichiers du workspace (16)** : `disque-lire-texte`, `disque-ecrire-texte`, `disque-lister`, `disque-creer-dossier`, `disque-supprimer-dossier` (dossier vide uniquement), `disque-compter-lignes`, `disque-modifie-le`, `disque-est-vide`, `disque-lire-json`, `disque-ecrire-json`, `disque-premieres-lignes`, `disque-dernieres-lignes`, `disque-remplacer-texte`, `disque-taille-dossier`, `disque-lister-recursif`, `fichier-comparer`.

Avec les 19 commandes numérotées activées dans la même version, **50 commandes** s'ajoutent au catalogue (35 → 85 actives).

### Contrat réseau
- Seuls `http` et `https` sont acceptés ; les identifiants dans l'adresse sont refusés.
- Les adresses loopback, privées, de lien local, réservées et multicast (IPv4 et IPv6, y compris les formes IPv4 « mappées ») sont **refusées par défaut**, contrôle fait au moment de la connexion (pas de contournement par « DNS rebinding »). `BERKIOS_SYSTEM_ALLOW_PRIVATE_NETWORK=1` les autorise pour un Bridge de confiance.
- Les redirections ne sont jamais suivies ; réponse limitée à 1 Mio (10 Mio pour `reseau-telecharger`, qui n'écrase jamais un fichier) ; durée limitée.
- `reseau-entetes` ne renvoie pas `set-cookie` ; `reseau-proxy-lire` retire les identifiants ; `reseau-interface-lister` n'expose pas les adresses matérielles.

### Durcissement des chemins
Les chemins du workspace sont désormais résolus avec `realpath` : un **lien symbolique pointant hors du dossier autorisé est refusé** (`path_outside_root`), pour les commandes existantes comme pour les nouvelles. Les parcours récursifs ignorent les liens symboliques.

## État

100 commandes spécifiées. Elles ne sont pas encore 100 handlers actifs dans l’interpréteur ; il faut les implémenter dans le bridge natif et tester leur parité avant activation.
