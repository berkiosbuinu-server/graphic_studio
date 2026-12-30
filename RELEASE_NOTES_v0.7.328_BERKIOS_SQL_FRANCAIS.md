# BERKIOS GRAPHIC STUDIO 0.7.328 — BERKIOS SQL 0.4.1

## Langage français

- Introduction d’une syntaxe française cohérente pour les commandes de données : `INSERER`, `LIRE`, `MODIFIER`, `SUPPRIMER`.
- Traduction des conditions : `SI`, `ET`, `OU`, `LIMITE`, `DECALAGE`, `DEFINIR`.
- Traduction des types et valeurs : `BOOLEEN`, `VRAI`, `FAUX`, `NUL`, `DEFAUT`, `AUTOENTIER`, `ENTIER`, `TEXTE`, `CHAINE`, `HORODATAGE`.
- Traduction des contraintes, relations et transactions : `PRIMAIRE CLE`, `CLE ETRANGERE`, `REFERENCE`, `SUR SUPPRESSION CASCADE`, `DEBUT`, `VALIDER`, `ANNULER`.
- Traduction des exemples de l’atelier et de la documentation.
- Conservation temporaire des anciens mots-clés anglais pour compatibilité avec les scripts existants.
- Les commandes françaises sont compilées en SQL PostgreSQL standard avant exécution.

## Vérifications

- Suite de tests BERKIOS SQL : 25 tests.
- Vérification TypeScript et compilation Studio effectuées séparément avant livraison.
