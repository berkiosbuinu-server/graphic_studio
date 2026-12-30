# BERKIOS GRAPHIC v0.5.46

- Ajout d’un onglet Code dans le ruban, avec choix de langue français/anglais, éditeur de brouillon et vérifications de style initiales.
- Menu contextuel des composants : « Écrire du code BERKIOS… ». Le brouillon est associé au composant et conservé localement.
- CLI BERKIOS CODE : `berkios installer temps` (alias `berkios install time`) installe un manifeste de bibliothèque local.
- Le compilateur existant (lexiques français/anglais, parsing et traduction) est conservé.

Limites : les brouillons Studio ne sont pas encore compilés en actions exécutables ; la bibliothèque temps installée est un manifeste/documentation, pas encore un module d’exécution importable.
